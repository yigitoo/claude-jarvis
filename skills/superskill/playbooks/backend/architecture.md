# Architecture

**Purpose:** decide the shape of the system - modules, boundaries, sync vs async, caching - at the simplest level that meets the PRD's numbers, and write it down so every agent builds the same thing.

**When to use:** phase 3 Design for M/L work; any work order that adds a module, queue, cache, external integration or new deployable; whenever someone proposes splitting a service.

## The Iron Law

```
START WITH A MODULAR MONOLITH. EVERY EXTRA MOVING PART NEEDS A NUMBER THAT JUSTIFIES IT.
```

"We might need it" is not a number. "p95 export takes 40 s and blocks the request; PRD requires < 2 s response" is.

## Process

1. **Read the PRD's non-functional requirements**: users, requests/s, data volume, latency targets, availability target, compliance. Missing? Ask the PM; do not guess high.
2. **Draw C4 level 1 and 2** (C4 model, Simon Brown): System Context (users, your system, external systems) and Containers (web app, API, database, worker, third parties). Mermaid in the RFC is enough. Level 3 (components) only for complex modules.
3. **Define modules by business capability** (billing, accounts, catalog), not by technical layer. Each module owns its tables, exposes a small interface, and never reads another module's tables directly.
4. **Mark the async edges**: anything slow (> ~1 s), unreliable (third-party), or fan-out (emails, webhooks) moves to a background job.
5. **Write an RFC** for L work or anything cross-cutting ([template](../../templates/rfc.md)), and an **ADR** per hard-to-reverse decision ([template](../../templates/adr.md), Michael Nygard format: context, decision, consequences).
6. **Plan review** - the eng lens in [plan-review.md](../pm/plan-review.md) checks this before Gate B.

## The modular monolith

```
src/
  modules/
    accounts/   api.ts (public interface)  service.ts  repo.ts  schema.ts  tests/
    billing/    api.ts  service.ts  repo.ts  events.ts  tests/
  shared/       db, logging, config, auth context, errors (no business logic)
  http/         routes -> module api
  jobs/         workers -> module api
```

Rules:
- Modules call each other only through `api.ts` (or emit events). Enforce with lint rules (e.g. dependency-cruiser, eslint boundaries, Go `internal/`, ArchUnit).
- No shared "utils" holding business rules.
- One database is fine; separate schemas or table prefixes per module keep future extraction cheap.

## When to split out a service

Split only when at least one is true and written in an ADR:

| Reason | Example |
|---|---|
| Different scaling profile | Video transcoding needs GPUs; the API does not |
| Different runtime/language required | ML inference in Python behind a TS product |
| Independent deploy cadence forced by team structure | Separate team owns payments and ships daily |
| Isolation for security/compliance | Card data scope (PCI) kept small |
| Blast radius | A crash-prone integration must not take down checkout |

Not reasons: "cleaner", "industry does it", "resume", "future scale" without numbers.

## Sync vs async

| Use | When | Notes |
|---|---|---|
| Synchronous request/response | User waits for the result, work < ~1 s, dependency is reliable | Set timeouts on every outbound call |
| Background job (queue) | Slow, retryable, or fan-out work | Jobs must be idempotent; record attempts; dead-letter after N tries |
| Scheduled job | Periodic work (digests, cleanup, billing runs) | Guard against overlap (lock); make it resumable |
| Events between modules | Other modules react to a fact ("OrderPlaced") | Past-tense names, versioned payloads, consumers idempotent |
| Webhooks (outbound) | Third parties react to your facts | See [api-design.md](api-design.md#webhooks) |

**Transactional outbox:** when a DB change must also publish an event/job, write the event row in the same transaction as the change, and let a relay publish it. Never "commit then publish" (lost events) or "publish then commit" (phantom events).

Queue choice: start with what you have - a Postgres-backed queue (`SELECT ... FOR UPDATE SKIP LOCKED` based libraries) or the platform's managed queue. Add a broker (RabbitMQ, Kafka, NATS, SQS) when throughput, ordering or fan-out needs exceed it.

## Caching

Order of preference:
1. **Don't** - fix the query and the index first ([data.md](data.md)).
2. **HTTP caching** - `Cache-Control`, `ETag`/`If-None-Match` for GETs; CDN for public content.
3. **In-process memoization** for tiny, hot, rarely changing data (feature flags, config).
4. **Shared cache** (Redis/Valkey) with explicit TTLs and a key naming scheme `module:entity:id:v1`.

Every cache needs: an invalidation rule written down, a TTL, a stampede plan (request coalescing or early refresh), and a metric for hit rate. Never cache authorization decisions across users.

## Resilience basics

- Timeouts on every network call (no library default of "forever").
- Retries only for idempotent operations, exponential backoff with jitter, capped.
- Circuit breaker or fallback for non-critical dependencies (recommendations, avatars).
- Graceful shutdown: stop accepting, finish in-flight, drain workers.
- Health endpoints: liveness (process up) vs readiness (dependencies reachable).

## Multi-tenancy (B2B SaaS)

Decide early, record in an ADR:

| Model | Isolation | Cost | Use when |
|---|---|---|---|
| Shared tables + `tenant_id` column | Logical; enforce in every query (row-level security helps) | Lowest | Default for most SaaS |
| Schema per tenant | Stronger; migrations per schema | Medium | Few large tenants, per-tenant customization |
| Database per tenant | Strongest | Highest | Regulated customers, data residency per tenant |

Details in [data.md](data.md#multi-tenancy).

## Checklist (Gate B, eng lens)

- [ ] C4 context + container diagram exists and matches the code layout.
- [ ] Every module has one owner and a public interface.
- [ ] Every outbound call has a timeout; retries only where idempotent.
- [ ] Slow/fan-out work is async; jobs are idempotent with dead-lettering.
- [ ] DB change + event publishing uses an outbox.
- [ ] Caches have TTL, invalidation rule, and are never cross-tenant.
- [ ] Each new moving part (service, broker, cache, store) has an ADR with the number that justified it.
- [ ] Failure modes listed: what happens when the DB, the queue, and each third party is down?

## Red flags

| Thought | Reality |
|---|---|
| "Let's do microservices to keep things clean" | Clean boundaries are a module discipline, not a network hop. |
| "Event sourcing will give us an audit log" | An `audit_events` table gives you an audit log. ES is a large commitment; ADR + user approval. |
| "We'll call the payment API inline, it's fast" | Until it isn't. Timeout, retry policy, and idempotency key. |
| "Cache it in Redis" | Did you look at the query plan first? |
| "Module B can just read module A's table" | That's how monoliths become balls of mud. Go through A's interface. |
| "Retry everything 3 times" | Retrying a non-idempotent POST double-charges customers. |

## Outputs

- `docs/superskill/rfc/RFC-xxxx-<slug>.md` with C4 diagrams, module map, async edges, failure modes.
- `docs/superskill/adr/ADR-xxxx-*.md` for each irreversible choice.
- Work orders that reference module names and interfaces ([planning.md](../pm/planning.md)).

Related: [backend.md](backend.md), [api-design.md](api-design.md), [data.md](data.md), [operations.md](operations.md), [stack-selection.md](stack-selection.md)
