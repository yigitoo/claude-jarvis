# Architecture

## Purpose / When to use

Decide the shape of the system: modules, boundaries, sync vs async communication, caching, and how decisions get recorded. Use it in Design (phase 3) for M/L work, when adding a new integration, queue or service, when performance numbers in the PRD are at risk, or when someone proposes splitting the system.

```
IRON LAW: START WITH THE SIMPLEST ARCHITECTURE THAT MEETS THE PRD'S NUMBERS.
A modular monolith is the default. Every extra moving part needs a requirement
that the simpler design demonstrably cannot meet - written down in an ADR.
```

## Process

1. **Extract the numbers** from the PRD: users, requests/s at peak, data volume and growth, latency targets (p95/p99), availability target, consistency needs, data residency. No numbers -> ask the PM; architecture without numbers is taste.
2. **Draw the context** (C4 level 1) and containers (C4 level 2). Identify external systems and trust boundaries.
3. **Define modules** around business capabilities, each with a public interface and private internals and data.
4. **Choose communication** per interaction: in-process call, sync HTTP, or async message (table below).
5. **Walk the failure modes**: each dependency slow, down, or returning garbage; duplicates; partial writes.
6. **Record decisions** as ADRs; put the diagrams and the walk-through in the RFC (`templates/rfc.md`).
7. **Review** with the eng lens of `playbooks/pm/plan-review.md` before Gate B.

## C4 model (just enough)

The C4 model (c4model.com) has four levels - System context, Container, Component, Code - plus supplementary System landscape, Dynamic and Deployment diagrams. For most work orders you need only:
- **Context**: the system, its users, external systems.
- **Container**: deployables and data stores (web app, API, worker, DB, cache, queue) and how they talk.
- **Dynamic** (optional): the sequence for one critical flow.

Keep diagrams as text in the repo (Mermaid or Structurizr DSL) so they diff and stay current.

```mermaid
flowchart LR
  user[User] --> web[Web app]
  web -->|HTTPS JSON, OpenAPI| api[API - modular monolith]
  api --> db[(PostgreSQL)]
  api --> outbox[(outbox table)] --> worker[Worker] --> email[Email provider]
```

## Modular monolith first

One deployable, internally split into modules (e.g. `billing`, `projects`, `identity`):
- Each module owns its tables (separate schema or table prefix); other modules never query them directly.
- Cross-module calls go through the module's public interface (functions/services), never its internals. Enforce with lint rules (dependency-cruiser, ArchUnit, Go `internal/`, import boundaries).
- Domain events inside the process for decoupling; the same events can later cross a network.
- Shared kernel only for truly generic code (IDs, money, time, errors).

**When to split a module into a service** - only when at least one is true and written in an ADR:
- Independent scaling with a very different resource profile (e.g. CPU-heavy media processing).
- Different availability or security boundary (PCI scope, untrusted code execution).
- Separate team that needs independent deploy cadence and is blocked by the shared one.
- Different technology is genuinely required (ML runtime, specialized language).

Not reasons: "cleaner", "the future", "resume". Splitting adds network failures, distributed transactions, versioning, and observability cost.

## Sync vs async

| Use | When | Notes |
|---|---|---|
| In-process call | Same deployable | Default |
| Sync HTTP/gRPC | Caller needs the answer now to respond | Timeouts on every call, retries only for idempotent ops with backoff + jitter, circuit breaker for flaky deps |
| Async message / job | Work can finish later; fan-out; slow or unreliable third parties; spikes | At-least-once delivery -> consumers must be idempotent; dead-letter queue; visible retry counts |

**Transactional outbox** - the fix for "write to DB and publish an event" (dual-write problem):
1. In the same DB transaction as the state change, insert the event into an `outbox` table.
2. A relay (poller or CDC such as Debezium) publishes outbox rows to the queue/broker and marks them sent.
3. Consumers dedupe by event ID (inbox table or idempotent upsert).

```sql
BEGIN;
UPDATE orders SET status = 'paid' WHERE id = $1;
INSERT INTO outbox (id, topic, payload) VALUES (gen_random_uuid(), 'order.paid', $2);
COMMIT;
```

Never call an external API or publish to a broker inside a DB transaction. For multi-step business processes across services use a saga (orchestrated steps with compensations), not distributed transactions.

## Caching

Cache only with a measured problem, and decide all four:
- **What and where**: HTTP caching (`Cache-Control`, `ETag` + conditional requests, CDN) first; then application cache (Redis); then in-process memoization.
- **Key**: include tenant/user and every input that changes the result. Wrong keys leak data across tenants.
- **Invalidation**: TTL + explicit delete on write (cache-aside), or versioned keys. Write the rule down.
- **Failure**: cache down must degrade to the source, not to errors. Protect against stampedes (request coalescing, jittered TTLs, stale-while-revalidate).

Never cache authorization decisions longer than you can tolerate a revoked user keeping access.

## Other building blocks (add only when needed)

| Need | Start with | Grow into |
|---|---|---|
| Background work | DB-backed job queue | Dedicated broker (SQS, RabbitMQ, NATS, Kafka) |
| Scheduled tasks | Platform cron / job-queue schedules | Workflow engine (Temporal etc.) for long-running processes |
| Search | Postgres full-text / trigram | Dedicated search engine |
| File storage | Object storage + signed URLs | CDN in front |
| Real-time | SSE or WebSockets from the monolith | Managed pub/sub |
| Multi-region | Single region + backups + CDN | Read replicas, then active-passive |

## ADRs

One decision per ADR, in `docs/superskill/adr/ADR-xxxx-<slug>.md` (`templates/adr.md`, created with `scripts/new.mjs adr "<title>"`). Nygard format: Title, Status (proposed/accepted/superseded), Context, Decision, Consequences. Write one for: stack choices, module boundaries, any new infrastructure component, consistency trade-offs, and every deviation from these defaults. ADRs are immutable once accepted - supersede, don't edit.

## Checklist

- [ ] PRD numbers captured (load, latency, availability, data size, residency)
- [ ] Context + container diagram in the RFC
- [ ] Module boundaries and data ownership defined and enforced
- [ ] Every remote call has a timeout; retries only on idempotent operations
- [ ] Dual writes replaced with outbox; consumers idempotent; DLQ exists
- [ ] Cache keys, invalidation and failure behavior written down (or no cache)
- [ ] ADR for every significant decision

## Red flags

| Thought | Reality |
|---|---|
| "Microservices so teams can move fast" | With one team you get a distributed monolith and slower moves. |
| "Save to DB, then publish the event" | The process dies between the two and they diverge. Outbox. |
| "Queue guarantees exactly once" | Assume at-least-once. Make consumers idempotent. |
| "Add Redis, it'll be faster" | Measure first. Then decide key, invalidation and failure mode. |
| "Retry everything 3 times" | Retrying non-idempotent calls duplicates side effects; retries without jitter cause storms. |
| "We'll document the decision later" | Write the ADR now while the context exists. |
| "Event sourcing / CQRS for this CRUD app" | Large complexity tax. Requires a written requirement (audit/replay) to justify. |

## Outputs

- RFC section with diagrams and failure-mode walk-through (`docs/superskill/rfc/`)
- ADRs (`docs/superskill/adr/`)

## Related

- `playbooks/backend/stack-selection.md`, `playbooks/backend/data.md`, `playbooks/backend/api-design.md`, `playbooks/backend/operations.md`
- `playbooks/pm/plan-review.md` (eng lens), `templates/rfc.md`, `templates/adr.md`
