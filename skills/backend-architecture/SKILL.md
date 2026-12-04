---
name: backend-architecture
description: Use when implementing or designing any backend work order (API, database, auth, jobs, integrations, server code), when deciding modules vs services, sync vs async, queues, caching or event publishing, when someone says "microservices", "add Redis", "publish an event after saving", "split this out", or when an architecture decision needs an ADR or C4 diagram - gives the modular-monolith defaults, outbox and caching rules, failure-mode walk-through and the per-work-order backend checklist.
---

# Backend Architecture

## Overview

Start with the simplest shape that meets the PRD's numbers - one deployable split into well-bounded modules - and make every extra moving part earn its place in an ADR. Then build each work order to the frozen contract with a fixed checklist.

**Core principle:** architecture without numbers is taste; implementation without a contract is guesswork.

## When to Use

- Every backend work order (the per-work-order process and checklist below apply)
- Design phase for M/L features: modules, data ownership, communication, caching, failure modes
- A new integration, queue, worker, cache or service is proposed
- "Save to the DB and then publish/send/notify" appears in a design
- Performance numbers in the PRD look at risk
- Someone proposes splitting the system, event sourcing, CQRS or a workflow engine

**When NOT to use:**
- Choosing the language/database/host itself - use `choosing-a-stack` first
- Endpoint shapes, errors, pagination - `api-design`
- Schema, migrations, indexes - `data-modeling`
- Capacity, load tests, sharding - `scalability`
- A bug - `systematic-debugging` first, then come back

## The Iron Laws

```
1. START WITH THE SIMPLEST ARCHITECTURE THAT MEETS THE PRD'S NUMBERS.
   A modular monolith is the default. Every extra moving part needs a written
   requirement the simpler design demonstrably cannot meet - in an ADR.

2. THE CONTRACT IS THE PRODUCT BOUNDARY.
   Design and freeze the API contract before implementation; implement to it; test against it.
   Changing a frozen contract is a PM decision, not an implementation detail.
```

## Design Process (phase 3, M/L work)

Create a todo per step.

1. **Extract the numbers** from the PRD: users, peak requests/s (read and write), data volume and growth, p95/p99 latency targets, availability target, consistency needs, data residency, RPO/RTO. Missing numbers -> ask the PM (NEEDS_CONTEXT). Back-of-envelope math lives in `scalability`.
2. **Draw C4 context and container diagrams** (Mermaid in the RFC). Mark external systems and trust boundaries (they feed `threat-modeling`).
3. **Define modules** around business capabilities. Each has a public interface, private internals and owns its tables.
4. **Choose communication** per interaction: in-process call, sync HTTP/gRPC, or async job/message (table below).
5. **Walk the failure modes** for every dependency and every write path (table below). Write each answer down.
6. **Decide caching** only for a measured or estimated problem; write key, invalidation and failure behavior.
7. **Record decisions** as ADRs; put diagrams and the failure walk-through in the RFC (`../superskill/templates/rfc.md`).
8. **Review** with the `plan-review` skill (engineering lens) before Gate B.

## C4 - Just Enough

C4 (c4model.com) has four levels - System context, Container, Component, Code - plus supplementary System landscape, Dynamic and Deployment diagrams. Most work needs only:

- **Context:** the system, its users, external systems.
- **Container:** deployables and data stores (web app, API, worker, DB, cache, queue, object storage) and how they talk.
- **Dynamic** (optional): the sequence of one critical flow.

Diagrams live as text in the repo (Mermaid or Structurizr DSL) so they diff and stay current.

```mermaid
flowchart LR
  user[User] --> web[Web app]
  web -->|HTTPS JSON, OpenAPI| api[API - modular monolith]
  api --> db[(PostgreSQL)]
  api --> outbox[(outbox table)] --> relay[Outbox relay] --> q[[Job queue]] --> worker[Worker]
  worker --> email[Email provider]
  worker --> s3[(Object storage)]
```

## Modular Monolith First

One deployable, internally split into modules (`billing`, `projects`, `identity`):

- Each module owns its tables (separate Postgres schema or table prefix). Other modules never query them directly.
- Cross-module calls go through the module's public interface, never its internals. Enforce mechanically: dependency-cruiser or ESLint import boundaries (TS), ArchUnit (JVM), Go `internal/` packages, import-linter (Python).
- In-process domain events decouple modules; the same events can later cross a network unchanged.
- Shared kernel only for truly generic code (IDs, money, time, errors).

Folder shape and a boundary-lint config are in `references/patterns.md`.

**Split a module into a service only when at least one is true, written in an ADR:**
- Very different resource profile needing independent scaling (CPU-heavy media processing, GPU inference)
- Different availability or security boundary (PCI scope, untrusted code execution)
- A separate team blocked by the shared deploy cadence
- Different technology genuinely required (ML runtime)

Not reasons: "cleaner", "the future", "resume". A split adds network failures, partial failures, versioning, distributed tracing and on-call cost.

## Sync vs Async

| Use | When | Rules |
|---|---|---|
| In-process call | Same deployable | Default |
| Sync HTTP/gRPC | Caller needs the answer to respond | Timeout on every call from the caller's budget; retries only for idempotent ops with backoff + jitter; circuit breaker for flaky deps (`scalability`) |
| Async job/message | Work can finish later; fan-out; slow or unreliable third parties; spikes | At-least-once delivery -> idempotent consumers; dead-letter queue; visible retry counts and queue age |

### Transactional outbox (the dual-write fix)

"Write to the DB, then publish an event/send an email" loses or duplicates messages when the process dies between the two. Fix:

1. In the **same DB transaction** as the state change, insert the event into an `outbox` table.
2. A relay (poller with `FOR UPDATE SKIP LOCKED`, or CDC such as Debezium) publishes rows and marks them sent.
3. Consumers dedupe by event ID (inbox table or idempotent upsert).

```sql
BEGIN;
UPDATE orders SET status = 'paid' WHERE id = $1 AND status = 'pending';
INSERT INTO outbox (id, topic, payload) VALUES (gen_random_uuid(), 'order.paid', $2);
COMMIT;
```

Never call an external API or publish to a broker inside a DB transaction. Multi-step processes across services use a saga (orchestrated steps with compensations), not distributed transactions. Full relay and inbox code: `references/patterns.md`.

## Failure-Mode Walk-Through

For every dependency and write path, answer in the RFC:

| Question | Typical answer |
|---|---|
| Dependency is slow | Timeout from budget; fallback or 503 + `Retry-After` |
| Dependency is down | Circuit open -> fallback (stale cache, queued for later, degraded feature agreed with PM) |
| Dependency returns garbage | Schema-validate responses from third parties; reject and alert |
| Request is retried / duplicated | Idempotency key or natural unique key; consumer dedupe |
| Process dies mid-operation | Single transaction; outbox for side effects; jobs resumable |
| Two users edit concurrently | Optimistic concurrency (version/ETag) or atomic update |
| Queue backs up | Bounded queue, age alert, backpressure (`scalability`) |

## Caching

Cache only with a measured or estimated problem, and decide all four:

- **What and where:** HTTP caching (`Cache-Control`, `ETag`, CDN) first; then an application cache (Redis/Valkey); then in-process memoization.
- **Key:** includes tenant/user and every input that changes the result. A wrong key leaks data across tenants.
- **Invalidation:** TTL + explicit delete on write (cache-aside), or versioned keys. Write the rule down.
- **Failure:** cache down degrades to the source, not to errors. Protect against stampedes (request coalescing, jittered TTL, stale-while-revalidate).

Never cache authorization decisions longer than you can tolerate a revoked user keeping access. Cache-aside code with coalescing: `references/patterns.md`.

## Other Building Blocks (add only when needed)

| Need | Start with | Grow into |
|---|---|---|
| Background work | DB-backed job queue | Dedicated broker (SQS, RabbitMQ, NATS, Kafka) |
| Scheduled tasks | Platform cron / queue schedules | Workflow engine (Temporal etc.) for long-running processes |
| Search | Postgres full-text / trigram | Dedicated search engine |
| Files | Object storage + signed URLs | CDN in front |
| Real-time | SSE or WebSockets from the monolith | Managed pub/sub |
| Multi-region | Single region, multi-AZ, backups, CDN | Read replicas, then active-passive |

## ADRs

One decision per ADR in `docs/superskill/adr/ADR-xxxx-<slug>.md`, created with `node ../superskill/scripts/new.mjs adr "<title>"` (`../superskill/templates/adr.md`). Nygard format: Title, Status (proposed/accepted/superseded), Context, Decision, Consequences. Write one for: stack choices, module boundaries, any new infrastructure component, consistency trade-offs, every deviation from these defaults. Accepted ADRs are immutable - supersede, don't edit. Example ADR: `references/patterns.md`.

## Per-Work-Order Process

Backend here is stack-agnostic; the project's existing conventions and the user's CLAUDE.md win. Implementer prompt: `../superskill/prompts/backend-implementer.md`.

1. **Read** the work order (`docs/superskill/work-orders/`), its PRD section, the contract (`docs/superskill/contracts/`), relevant ADRs. Run `node ../superskill/scripts/detect-stack.mjs`; read existing code for framework, ORM, migration tool, test runner, error and logging conventions. Follow them.
2. **Clarify** anything the work order or contract leaves open (status codes, limits, permissions, retention) - report NEEDS_CONTEXT, don't guess.
3. **Design the change:** data changes (expand/contract if live - `data-modeling`), authz rule per operation (`security-hardening`), failure modes (table above), telemetry that proves it works (`operations-sre`).
4. **Test first** with the `test-driven-development` skill: domain unit tests, integration tests against a real database (Testcontainers, not mocks of your own DB), contract tests validating responses against the OpenAPI document.
5. **Implement** in small commits (`git-workflow`). Keep handlers thin: parse/validate -> authenticate/authorize -> domain logic -> persist (+ outbox) -> respond.
6. **Verify** with real commands (`verification-before-completion`): tests, typecheck/lint, migration up on a fresh DB, contract validation, security scans. Paste the output.
7. **Report** one status - DONE / DONE_WITH_CONCERNS / BLOCKED / NEEDS_CONTEXT - with `../superskill/templates/report.md` into `.superskill/reports/`, including contract deviations and follow-ups.

### Per-work-order checklist

**Contract**
- [ ] Every implemented operation matches the frozen contract (paths, params, bodies, status codes, headers)
- [ ] Errors are RFC 9457 problem details with stable `type` URIs
- [ ] Contract tests pass; no undocumented fields in responses

**Correctness and data**
- [ ] Input validated at the boundary (schema); business rules in the domain layer
- [ ] Migrations backward compatible with the running version (expand/contract); tested at realistic size for large tables
- [ ] Multi-write invariants in one transaction; no external calls inside transactions; outbox for "write + publish"
- [ ] Retryable mutations idempotent (idempotency key or natural key)
- [ ] New list/filter queries have supporting indexes; pagination bounded

**Security**
- [ ] Authn required unless explicitly public; authz per object (no IDOR), deny by default, tenant scoped
- [ ] No secrets in code, logs, errors or the client; new secrets in the secret manager
- [ ] New dependencies justified, pinned via lockfile, scanned
- [ ] Rate limits on auth, expensive and public endpoints
- [ ] LLM features: injection and output-handling controls (`building-ai-features`)

**Operations**
- [ ] Structured logs with request/trace ID; no PII or tokens logged
- [ ] Metrics/spans for the new path; SLO impact considered; alert if user-facing and critical
- [ ] Config via environment; risky behavior behind a flag; rollback path known
- [ ] Runbook entry for new failure modes (jobs, integrations, queues)

### Defaults when the project has none

- Boring, proven technology; one deployable; PostgreSQL; managed hosting.
- OpenAPI contract in the repo; generated server types/validators; generated FE client.
- 12-factor config; `/livez` and `/readyz`; graceful shutdown.
- UTC everywhere; ISO 8601 on the wire; money as integer minor units or decimal, never float.
- Public IDs opaque and non-sequential (UUIDv7 or ULID index well).

## Worked Example: "Send a receipt email when an order is paid"

<Bad>
```ts
await db.transaction(async (tx) => {
  await tx.update(orders).set({ status: "paid" }).where(eq(orders.id, id));
  await emailClient.send(receiptFor(id)); // network call inside the transaction
});
```
Holds a DB connection and row lock during an HTTP call; if the email succeeds and the commit fails, the customer gets a receipt for an unpaid order; if the process dies after commit, no receipt and no retry.
</Bad>

<Good>
```ts
await db.transaction(async (tx) => {
  const updated = await tx.update(orders).set({ status: "paid" })
    .where(and(eq(orders.id, id), eq(orders.status, "pending"))).returning({ id: orders.id });
  if (updated.length === 0) throw new ConflictError("order-not-pending");
  await tx.insert(outbox).values({ id: randomUUID(), topic: "order.paid", payload: { orderId: id } });
});
// relay -> queue -> worker: sendReceipt(event) with idempotency key = event.id
```
State change and intent to send commit atomically; the worker retries with backoff; the email provider call carries the event ID as its idempotency key so a retry never double-sends.
</Good>

## Common Rationalizations

| Excuse | Reality |
|---|---|
| "Microservices so teams can move fast" | With one team you get a distributed monolith and slower moves. |
| "Save to DB, then publish the event" | The process dies between the two and they diverge. Outbox. |
| "The queue guarantees exactly once" | Assume at-least-once. Make consumers idempotent. |
| "Add Redis, it'll be faster" | Measure first. Then decide key, invalidation and failure mode. |
| "Retry everything 3 times" | Retrying non-idempotent calls duplicates side effects; retries without jitter cause storms. |
| "We'll document the decision later" | Write the ADR now while the context exists. |
| "Event sourcing / CQRS for this CRUD app" | Large complexity tax. Needs a written requirement (audit/replay) to justify. |
| "I'll tweak the response shape, FE can adapt" | The contract is frozen. Propose the change to the PM. |
| "Auth can come later" | Retrofitted authz misses objects. Decide the rule per operation now. |
| "Mock the database in tests, it's faster" | You ship SQL that never ran. Integration tests use a real DB. |
| "It works locally" | Evidence is CI + contract tests + a migration on a fresh DB. |

## Red Flags - STOP

- A new service, queue, cache or datastore without an ADR naming the requirement
- A network call inside a DB transaction
- One module importing another module's internals or querying its tables
- A remote call without a timeout
- A retry on a non-idempotent operation without an idempotency key
- Code written before the contract is frozen
- Handler with business logic, SQL and HTTP calls interleaved

## Quick Reference

| Topic | Default |
|---|---|
| Shape | Modular monolith, modules own their tables |
| Diagrams | C4 context + container in Mermaid, in the RFC |
| Write + publish | Transactional outbox + idempotent consumer |
| Remote calls | Timeout always; retry only idempotent, with jitter |
| Cache | Only measured; key includes tenant; TTL + delete on write |
| Decisions | One ADR each, immutable once accepted |
| Handler shape | validate -> authorize -> domain -> persist -> respond |

## Integration

- **Before:** `choosing-a-stack`, `writing-prds`, `api-design` (contract), `threat-modeling` (boundaries)
- **During:** `data-modeling`, `security-hardening`, `test-driven-development`, `git-workflow`
- **After:** `verification-before-completion`, `code-review`, `operations-sre`, `scalability` when numbers are at risk
- **Plan review:** `plan-review` (engineering lens)
- **Shared assets:** `../superskill/templates/rfc.md`, `../superskill/templates/adr.md`, `../superskill/templates/work-order.md`, `../superskill/templates/report.md`, `../superskill/templates/api-contract.openapi.yaml`, `../superskill/prompts/backend-implementer.md`, `../superskill/scripts/detect-stack.mjs`, `../superskill/scripts/new.mjs`
- **References:** `references/patterns.md` (module layout, outbox relay, inbox, cache-aside, saga, ADR example)

Rationalization-table and red-flag format adapted from obra/superpowers test-driven-development (MIT).
