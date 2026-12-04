# Scalability

## Purpose / When to use

Make the system hold its numbers as load grows - and know, with evidence, where it breaks. Use it in Design when the PRD states volume, latency or cost targets; before a launch or campaign that can spike traffic; when p95/p99 or cost per request drifts; and when someone proposes sharding, multi-region or "rewrite for scale".

This file is about **capacity and load**. Module boundaries, caching basics and the outbox live in `playbooks/backend/architecture.md`; SLOs, alerts and deploys in `playbooks/backend/operations.md`; indexes and query shapes in `playbooks/backend/data.md`; per-endpoint rate-limit headers in `playbooks/backend/api-design.md`; profiling and the optimization loop in `playbooks/engineering/performance.md`.

```
IRON LAW: NO SCALING WORK WITHOUT A NUMBER AND A LOAD TEST.
Estimate the load, find the first bottleneck by measuring, fix that one, re-test.
Never add a cache, shard, region or queue for load you have not estimated or observed.
```

## Process

1. **Write the targets** in the RFC: peak QPS (read and write separately), data growth per month, p95/p99 latency per critical endpoint, availability SLO, cost ceiling per request or per active user.
2. **Back-of-envelope** (below) - is this an MVP-size problem or a scale problem? Most products are the former for a long time.
3. **Pick the tier** (MVP / growth / scale, last section) and apply only that tier's checklist.
4. **Load test** in staging with production-like data volume; find the first bottleneck (CPU, DB connections, a lock, a slow query, a third party).
5. **Fix the bottleneck**, re-run the same test, record before/after in the report. Repeat until targets are met with headroom.
6. **Guard it**: SLO alerts (`operations.md`), a perf budget in CI (`engineering/performance.md`), a scheduled soak test before big launches.

## Back-of-envelope capacity planning

Round aggressively; the goal is the order of magnitude. One day is about 86,400 s - use 10^5 for mental math.

```
avg QPS      = daily_active_users x actions_per_user_per_day / 86,400
peak QPS     = avg QPS x peak factor        (assume 2-10x; measure your own once live)
write QPS    = peak QPS x write share
storage/yr   = writes_per_day x bytes_per_record x 365 x (1 + index/replica overhead)
bandwidth    = peak QPS x avg response bytes
concurrency  = throughput x latency          (Little's Law: 200 req/s x 0.25 s = 50 in flight)
instances    = peak QPS / (safe QPS per instance at target p95)   then + N+1 headroom
```

Example: 50k DAU x 40 requests/day = 2M/day = ~23 avg QPS; x5 peak = ~115 QPS. One well-indexed Postgres and two small app instances handle that. Write the numbers in the RFC so a reviewer can disagree with an input, not with a feeling.

"Safe QPS per instance" comes from your load test, never from a blog post.

## Load testing

Tools: **k6** (JS scripts, thresholds as pass/fail, Grafana), **Locust** (Python, user-behavior classes). Others are fine; the discipline matters more than the tool.

| Test type (k6 naming) | Shape | Answers |
|---|---|---|
| Smoke | Minimal VUs, short | Does the script and the system work at all? Run on every change to the test |
| Average-load | Typical production traffic, ramp up, hold, ramp down | Do we meet SLOs on a normal day? |
| Stress | Above average (e.g. expected peak and beyond) | How do we degrade near the limit? |
| Soak | Average load for hours | Leaks, connection exhaustion, disk/queue growth, slow drift |
| Spike | Sudden large burst, short | Autoscaling, cold starts, queue absorption, load shedding |
| Breakpoint | Steady ramp until failure | Max capacity; where it breaks first |

Rules:
- Model real traffic: the mix of endpoints, think time, realistic payloads, authenticated users, cache-hit ratio close to production. One endpoint hammered in a loop proves little.
- Set thresholds as pass/fail (k6 `thresholds: { http_req_duration: ['p(95)<300'], http_req_failed: ['rate<0.01'] }`).
- Seed data volume like production (a query fast on 1k rows can be slow on 10M).
- Watch the server side while testing: CPU, memory, DB connections, slow-query log, queue depth, GC. The client graph only tells you *that* it broke.
- Never load test production or third-party APIs without explicit approval (stop condition: spending/external).

## Horizontal scaling and statelessness

- App instances hold **no** user state: sessions in a store or signed cookies, uploads to object storage, jobs in a queue, caches shared or disposable. Any instance can serve any request; any instance can die.
- Health (`/livez` process alive) and readiness (`/readyz` deps reachable, warm) endpoints; graceful shutdown drains in-flight requests and stops taking jobs.
- Autoscale on a signal that leads the pain (CPU, in-flight requests, queue age) with min instances >= 2 for anything user-facing.
- Scale up (bigger box) before scaling out when it is cheaper and simpler - especially the database.

## Database scaling ladder (climb only when measured)

1. **Fix queries and indexes** (`data.md`, `EXPLAIN ANALYZE` in `engineering/performance.md`). Most "DB is slow" is one missing index or an N+1.
2. **Connection pooling**: every app instance x pool size must stay under the DB's connection limit. Use a pooler (e.g. PgBouncer in transaction mode for Postgres; check prepared-statement support in your pooler version). Size pools small; more connections than cores x a few usually makes it slower.
3. **Vertical scale** and storage IOPS.
4. **Caching** (below) for hot, read-heavy, tolerably stale data.
5. **Read replicas** for read-heavy traffic: route reads that tolerate replica lag; read-your-own-writes paths stay on the primary (or wait for the replica LSN). Monitor lag.
6. **Partitioning** (same DB, e.g. by time) for huge append-only tables: cheap retention (drop old partitions), smaller indexes.
7. **Sharding** (data split across databases) - last resort.

**When NOT to shard**: under a few TB, when vertical scale + replicas + partitioning still work, when you lack a natural shard key that keeps most queries on one shard (usually `tenant_id`), or when you need cross-shard transactions and joins. Sharding costs you rebalancing, cross-shard queries, uniqueness, migrations x N and on-call complexity forever. Consider a distributed SQL database before hand-rolled sharding.

## Caching layers

Order: browser/HTTP cache -> CDN -> application cache (Redis/Valkey/Memcached) -> in-process. Basics (cache-aside, TTL, stampede protection, "never cache authz too long") are in `architecture.md`. At scale add:

- **Hit ratio as a metric** with an alert; a cold or flushed cache is a load spike on the DB - load test that case.
- **Invalidation contract** per key family: event-driven delete on write (from the outbox) + TTL as a safety net. Versioned keys (`user:v3:123`) for schema changes.
- **Hot keys**: replicate or add a small in-process layer with a short TTL; request coalescing so only one miss fetches.
- **Negative caching** (short TTL for "not found") to stop enumeration from hitting the DB.
- Cache sizes and eviction policy chosen, not defaulted.

## Queues and backpressure

- Move slow, spiky or third-party work off the request path (`architecture.md` for outbox and idempotent consumers).
- **Bounded queues**: unlimited queues turn overload into unbounded latency and memory. Alert on queue **age** (oldest message), not only depth.
- **Backpressure**: when consumers fall behind, producers slow down or get `429`/`503` with `Retry-After` - don't silently buffer forever.
- Consumer concurrency is capped by the downstream (DB pool, third-party rate limit), not by how many workers you can start.
- Dead-letter queue with a replay tool; poison messages must not block the queue.

## Rate limiting and load shedding

- Rate limit per API key/user/IP with a token bucket or sliding window in a shared store; separate, stricter limits for expensive endpoints (search, exports, LLM calls) and auth endpoints. Contract and headers: `api-design.md`.
- **Load shedding**: when saturated (in-flight requests or queue age over a threshold), reject early and cheaply (`503` + `Retry-After`) instead of timing out everyone. Shed low-priority traffic first (background sync, analytics) and keep checkout/login.
- Admission control at the edge (CDN/WAF/gateway) for abusive patterns before they reach the app.

## Retries, timeouts, circuit breakers, bulkheads

- **Timeouts on every remote call**, set from the caller's budget: if the endpoint SLO is 500 ms, a dependency cannot get 2 s. Propagate a deadline.
- **Retries** only for idempotent operations (or with an idempotency key), only on retryable errors (timeouts, `429`, `503`, connection resets), with a small cap (e.g. 2-3) and **exponential backoff with jitter**: `sleep = random(0, min(cap, base x 2^attempt))` ("full jitter", AWS Architecture Blog). Honor `Retry-After`. Retry at one layer only - nested retries multiply (3 x 3 x 3 = 27 calls).
- **Retry budget**: cap retries as a share of traffic (e.g. 10%) so retries cannot double the load during an outage.
- **Circuit breaker** per dependency: after N failures open (fail fast with a fallback), half-open probe, close on success.
- **Bulkheads**: separate pools/concurrency limits per dependency and per traffic class so one slow third party cannot take every thread or DB connection.
- **Fallbacks** designed with the PM: stale cache, degraded feature, queued for later - each one written down.

## Multi-region (when, and what it costs)

Go multi-region only for a stated need: an availability SLO a single region can't meet, data-residency law, or latency for users far from the region that you measured. Costs: data replication and conflict handling, 2x+ infrastructure, cross-region egress fees, harder deploys and incident response. Steps in order: CDN for static and cacheable content -> multi-AZ in one region (default for production) -> read replicas/edge reads in other regions -> active-passive failover with tested runbooks -> active-active (only with a data model designed for it).

## Cost per request

- Track cost per request (or per active user / per job) monthly: compute + DB + cache + egress + third parties (LLM tokens, email, SMS) divided by volume.
- Put the biggest line items on a dashboard; set a budget alert.
- Common wins: right-size instances from load-test data, cache expensive reads, batch writes, compress responses, move large downloads to the CDN, kill idle environments, cap LLM tokens (`backend/ai-features.md`).

## Performance budgets and SLOs

- Per critical endpoint: p95 and p99 latency targets plus error rate (SLO mechanics and burn-rate alerts in `operations.md`). Averages hide tail pain; p99 is what your busiest users feel.
- Tail latency compounds: a page making 10 parallel calls sees roughly the slowest of them. Reduce fan-out or hedge only idempotent reads.
- Budgets live in the RFC and the load-test thresholds - the same numbers.

## Scale-readiness checklist per tier

**MVP** (validate demand; up to roughly tens of QPS):
- [ ] Back-of-envelope numbers in the RFC; single region, multi-AZ managed DB with PITR
- [ ] Stateless app, >= 2 instances or a managed platform with health checks
- [ ] Indexes for every list/filter query; pooled DB connections; timeouts on all remote calls
- [ ] Basic rate limits on auth and expensive endpoints; smoke + average-load test once before launch

**Growth** (real traffic, launches, spikes):
- [ ] p95/p99 SLOs with burn-rate alerts; load + spike + soak tests before each big launch
- [ ] Background work in a queue with DLQ, age alerts and bounded concurrency
- [ ] CDN + HTTP caching; application cache with documented invalidation and hit-ratio metric
- [ ] Retries with jitter + retry cap; circuit breakers and bulkheads on third parties; load shedding path tested
- [ ] Read replicas if reads dominate and queries are already tuned; cost per request tracked

**Scale** (sustained high load, large data, strict SLOs):
- [ ] Breakpoint test per quarter; capacity plan with 6-12 month growth model
- [ ] Partitioning for large tables; sharding/distributed SQL only with a written ADR and shard key analysis
- [ ] Multi-region only for a stated need, with failover drills
- [ ] Per-tenant quotas and noisy-neighbor isolation; cost budgets per team/feature

## Red flags

| Thought | Reality |
|---|---|
| "We need to be ready for millions of users" | You need the numbers for next quarter. Estimate, test, add headroom. |
| "Let's shard now so we don't have to later" | You'll pay the complexity every day for a problem you may never have. Climb the ladder. |
| "Add a cache, it'll be faster" | Without a hit-ratio target and an invalidation rule it's a stale-data bug generator. |
| "Average latency is fine" | p99 is where users churn. Measure the tail. |
| "Just retry 5 times" | Without jitter, cap and idempotency, retries turn a blip into an outage. |
| "The load test passed on an empty DB" | Seed production-like volume or the result is fiction. |
| "Autoscaling will handle the spike" | Not faster than cold starts and DB connection limits. Spike-test it. |
| "Queues fix overload" | An unbounded queue just moves the outage and adds latency. Bound it, shed load. |

## Outputs

- Capacity estimate and targets in the RFC; load-test scripts in the repo (`load/` or the project's location) with thresholds; before/after results in the work-order report; scale-readiness checklist for the current tier; ADR for any sharding or multi-region decision

## Related

- `playbooks/backend/architecture.md`, `playbooks/backend/data.md`, `playbooks/backend/api-design.md`, `playbooks/backend/operations.md`, `playbooks/backend/ai-features.md`
- `playbooks/engineering/performance.md`, `playbooks/engineering/verification.md`, `playbooks/pm/delivery.md`
