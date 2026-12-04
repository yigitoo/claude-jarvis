---
name: scalability
description: Use when a PRD states volume, latency, availability or cost targets, before a launch or campaign that can spike traffic, when p95/p99 latency, DB connections, queue age or cost per request drift, when a dependency outage cascades, or when someone proposes sharding, read replicas, multi-region, autoscaling, "add a cache/queue" or "rewrite for scale" - gives capacity math, load-test discipline, the database scaling ladder, resilience patterns and per-tier readiness checklists.
---

# Scalability

## Overview

Make the system hold its numbers as load grows - and know, with evidence, where it breaks first.

**Core principle:** estimate, measure, fix the first bottleneck, re-measure. Scaling work without a number and a load test is guessing with infrastructure.

## When to Use

- The PRD has peak users, QPS, data volume, p95/p99 or availability targets
- A launch, campaign, import or seasonal spike is coming
- Latency tails, DB connection errors, queue age, timeouts or cost per request are drifting
- A third-party outage took the whole app down (missing timeouts/bulkheads)
- Proposals: sharding, replicas, multi-region, Kubernetes for scale, new cache/queue, rewrite

**When NOT to use:**
- Module boundaries, outbox, cache basics -> `backend-architecture`
- Index and query fixes -> `data-modeling` (first rung of the ladder, usually the whole fix)
- Profiling a single slow function -> `performance-optimization`
- SLO definitions and alerting -> `operations-sre`

## The Iron Law

```
NO SCALING WORK WITHOUT A NUMBER AND A LOAD TEST.
Estimate the load, find the first bottleneck by measuring, fix that one, re-test.
Never add a cache, shard, region or queue for load you have not estimated or observed.
```

## Process

Create a todo per step.

1. **Write the targets** in the RFC: peak QPS (read and write separately), data growth per month, p95/p99 per critical endpoint, availability SLO, cost ceiling per request or per active user.
2. **Back-of-envelope** (below; worked examples in `references/capacity-math.md`). Is this an MVP-size problem or a scale problem? Most products are MVP-size for a long time.
3. **Pick the tier** (MVP / growth / scale) and apply only that tier's checklist.
4. **Load test** in staging with production-like data volume; watch server-side metrics; find the first bottleneck (CPU, DB connections, a lock, a slow query, a third party).
5. **Fix that bottleneck only**, re-run the same test, record before/after in the work-order report. Repeat until targets are met with headroom (aim for ~2x on peak).
6. **Guard it:** SLO burn-rate alerts (`operations-sre`), perf thresholds in CI (`performance-optimization`), a soak/spike test before big launches.

## Back-of-Envelope

Round aggressively; aim for the order of magnitude. One day ~ 86,400 s - use 10^5 for mental math.

```
avg QPS      = DAU x actions_per_user_per_day / 86,400
peak QPS     = avg QPS x peak factor          (assume 2-10x; measure once live)
write QPS    = peak QPS x write share
storage/yr   = writes_per_day x bytes_per_record x 365 x (1 + index/replica overhead)
bandwidth    = peak QPS x avg response bytes
concurrency  = throughput x latency           (Little's Law: 200 req/s x 0.25 s = 50 in flight)
instances    = peak QPS / safe QPS per instance at target p95, then N+1
DB conns     = instances x pool size  <=  DB max_connections minus reserve
```

Example: 50k DAU x 40 requests/day = 2M/day ~ 23 avg QPS; x5 peak ~ 115 QPS. One well-indexed Postgres and two small app instances handle that. Write the inputs in the RFC so a reviewer can disagree with an input, not a feeling. "Safe QPS per instance" comes from your load test, never a blog post.

## Load Testing

Tools: **k6** (JS scripts, thresholds as pass/fail), **Locust** (Python user classes). The discipline matters more than the tool.

| Test (k6 naming) | Shape | Answers |
|---|---|---|
| Smoke | Minimal VUs, short | Does the script and system work at all? |
| Average-load | Typical traffic: ramp, hold, ramp down | Do we meet SLOs on a normal day? |
| Stress | Above average (peak and beyond) | How do we degrade near the limit? |
| Soak | Average load for hours | Leaks, connection exhaustion, disk/queue growth, drift |
| Spike | Sudden large burst | Autoscaling, cold starts, queue absorption, shedding |
| Breakpoint | Steady ramp until failure | Max capacity; what breaks first |

Rules:
- Model real traffic: endpoint mix, think time, realistic payloads, authenticated users, production-like cache hit ratio. One endpoint in a loop proves little.
- Thresholds are pass/fail: `thresholds: { http_req_duration: ['p(95)<300'], http_req_failed: ['rate<0.01'] }`.
- Seed production-like data volume (fast on 1k rows can be slow on 10M).
- Watch the server side: CPU, memory, DB connections, slow-query log, locks, queue depth/age, GC. The client graph only tells you *that* it broke.
- Never load test production or third-party APIs without explicit approval (stop condition: spending/external). Stub third parties.

```js
// load/checkout.js
import http from "k6/http";
import { check, sleep } from "k6";
export const options = {
  scenarios: { avg: { executor: "ramping-vus", stages: [
    { duration: "2m", target: 50 }, { duration: "10m", target: 50 }, { duration: "2m", target: 0 } ] } },
  thresholds: { "http_req_duration{name:list}": ["p(95)<300"], http_req_failed: ["rate<0.01"] },
};
export default function () {
  const h = { headers: { Authorization: `Bearer ${__ENV.TOKEN}` } };
  const r = http.get(`${__ENV.BASE}/v1/invoices?limit=25`, { ...h, tags: { name: "list" } });
  check(r, { "200": (x) => x.status === 200 });
  sleep(Math.random() * 3 + 1);   // think time
}
```

## Horizontal Scaling and Statelessness

- App instances hold **no** user state: sessions in a store or signed cookies, uploads to object storage, jobs in a queue, caches shared or disposable. Any instance can serve any request and can die.
- `/livez` (process alive) and `/readyz` (dependencies reachable, warm); graceful shutdown drains in-flight requests and stops taking jobs.
- Autoscale on a signal that leads the pain (CPU, in-flight requests, queue age); min instances >= 2 for user-facing services.
- Scale up before scaling out when it is cheaper and simpler - especially the database.

## Database Scaling Ladder (climb only when measured)

1. **Fix queries and indexes** (`data-modeling`). Most "DB is slow" is one missing index or an N+1.
2. **Connection pooling:** instances x pool size stays under the DB limit. Use a pooler (PgBouncer in transaction mode for Postgres; check prepared-statement support in your pooler/driver versions). Small pools; more connections than a few times the core count usually makes it slower.
3. **Vertical scale** and storage IOPS.
4. **Caching** for hot, read-heavy, tolerably stale data (below).
5. **Read replicas:** route reads that tolerate lag; read-your-own-writes stays on the primary (or waits for the replica LSN). Monitor lag.
6. **Partitioning** (same DB, e.g. by time) for huge append-only tables: cheap retention, smaller indexes.
7. **Sharding** - last resort.

**When NOT to shard:** under a few TB; while vertical + replicas + partitioning still work; without a natural shard key that keeps most queries on one shard (usually `tenant_id`); when you need cross-shard transactions and joins. Sharding costs rebalancing, cross-shard queries, global uniqueness, migrations x N and on-call complexity forever. Consider distributed SQL before hand-rolled sharding.

## Caching at Scale

Order: browser/HTTP -> CDN -> application cache (Redis/Valkey/Memcached) -> in-process. Basics (cache-aside, key design, stampede protection, never cache authz too long) are in `backend-architecture`. At scale add:

- **Hit ratio as a metric** with an alert; a cold or flushed cache is a load spike on the DB - load test that case.
- **Invalidation contract** per key family: event-driven delete on write (from the outbox) + TTL safety net; versioned keys for schema changes.
- **Hot keys:** replicate or add a short-TTL in-process layer; coalesce misses so only one fetch runs.
- **Negative caching** (short TTL for "not found") to stop enumeration from hitting the DB.
- Size and eviction policy chosen, not defaulted.

## Queues and Backpressure

- Slow, spiky or third-party work leaves the request path (outbox and idempotent consumers: `backend-architecture`).
- **Bounded queues;** alert on queue **age** (oldest message), not only depth.
- **Backpressure:** producers slow down or get `429`/`503` + `Retry-After` when consumers fall behind - never buffer forever.
- Consumer concurrency capped by the downstream (DB pool, third-party rate limit).
- Dead-letter queue with a replay tool; poison messages never block the queue.

## Rate Limiting and Load Shedding

- Per key/user/IP limits with a token bucket or sliding window in a shared store; stricter for expensive (search, export, LLM) and auth endpoints. Headers and contract: `api-design`.
- **Load shedding:** when saturated (in-flight requests or queue age over a threshold), reject early and cheaply (`503` + `Retry-After`) instead of timing everyone out. Shed low-priority traffic first; keep login and checkout.
- Admission control at the edge (CDN/WAF/gateway) for abusive patterns.

## Resilience: Timeouts, Retries, Breakers, Bulkheads

- **Timeout on every remote call**, from the caller's budget; propagate a deadline.
- **Retries** only for idempotent operations (or with an idempotency key), only on retryable errors (timeouts, `429`, `503`, connection resets), small cap (2-3), **exponential backoff with full jitter** (`sleep = random(0, min(cap, base x 2^attempt))`, AWS Architecture Blog). Honor `Retry-After`. Retry at one layer only (3 x 3 x 3 = 27 calls).
- **Retry budget:** retries capped as a share of traffic (e.g. 10%).
- **Circuit breaker** per dependency: open after failures, fail fast with a fallback, half-open probe.
- **Bulkheads:** separate pools/concurrency limits per dependency and traffic class.
- **Fallbacks** designed with the PM and written down.

Code for each: `references/resilience-patterns.md`.

## Multi-Region

Only for a stated need: an availability SLO one region cannot meet, data-residency law, or measured latency for distant users. Costs: replication and conflicts, 2x+ infrastructure, egress fees, harder deploys and incidents. Order: CDN -> multi-AZ in one region (production default) -> read replicas/edge reads elsewhere -> active-passive with tested failover -> active-active only with a data model designed for it.

## Cost per Request

- Track monthly: compute + DB + cache + egress + third parties (LLM tokens, email, SMS) / volume.
- Biggest line items on a dashboard; budget alert.
- Wins: right-size from load-test data, cache expensive reads, batch writes, compress, CDN for large downloads, kill idle environments, cap LLM tokens (`building-ai-features`).

## Performance Budgets

- Per critical endpoint: p95 and p99 plus error rate; the same numbers in the RFC, the load-test thresholds and the SLOs (`operations-sre`).
- Tail latency compounds: a page with 10 parallel calls sees roughly the slowest. Reduce fan-out; hedge only idempotent reads.

## Scale-Readiness Checklists

**MVP** (validating demand; up to roughly tens of QPS)
- [ ] Back-of-envelope numbers in the RFC; single region, multi-AZ managed DB with PITR
- [ ] Stateless app, >= 2 instances or a managed platform with health checks
- [ ] Indexes for every list/filter query; pooled DB connections; timeouts on all remote calls
- [ ] Basic rate limits on auth and expensive endpoints; smoke + average-load test once before launch

**Growth** (real traffic, launches, spikes)
- [ ] p95/p99 SLOs with burn-rate alerts; load + spike + soak tests before each big launch
- [ ] Background work in a queue with DLQ, age alerts and bounded concurrency
- [ ] CDN + HTTP caching; application cache with documented invalidation and hit-ratio metric
- [ ] Retries with jitter + retry cap; breakers and bulkheads on third parties; load-shedding path tested
- [ ] Read replicas if reads dominate and queries are tuned; cost per request tracked

**Scale** (sustained high load, large data, strict SLOs)
- [ ] Breakpoint test per quarter; capacity plan with a 6-12 month growth model
- [ ] Partitioning for large tables; sharding/distributed SQL only with an ADR and shard-key analysis
- [ ] Multi-region only for a stated need, with failover drills
- [ ] Per-tenant quotas and noisy-neighbor isolation; cost budgets per team/feature

## Worked Example

**Symptom:** list endpoint p95 went from 120 ms to 1.8 s after a customer import; the team proposes Redis.

<Bad>
Add Redis cache-aside for the list, TTL 10 min. p95 looks fine in a demo; users now see stale invoices after paying; on cache flush the DB falls over.
</Bad>

<Good>
1. Load test reproduces: p95 1.7 s at 40 QPS with 8M invoices seeded.
2. Server side: DB CPU 90%, `pg_stat_statements` top query = the list, plan shows `Seq Scan` + `Sort` (filter `tenant_id, status`, sort `created_at`).
3. Fix one bottleneck: `CREATE INDEX CONCURRENTLY ... (tenant_id, status, created_at DESC, id DESC)`.
4. Re-run the same test: p95 95 ms, DB CPU 25%. Recorded before/after in the report. No cache needed.
</Good>

## Common Rationalizations

| Excuse | Reality |
|---|---|
| "We need to be ready for millions of users" | You need next quarter's numbers. Estimate, test, add headroom. |
| "Shard now so we don't have to later" | You pay the complexity daily for a problem you may never have. Climb the ladder. |
| "Add a cache, it'll be faster" | Without a hit-ratio target and invalidation rule it generates stale-data bugs. |
| "Average latency is fine" | p99 is where users churn. Measure the tail. |
| "Just retry 5 times" | Without jitter, cap and idempotency, retries turn a blip into an outage. |
| "The load test passed on an empty DB" | Seed production-like volume or the result is fiction. |
| "Autoscaling will handle the spike" | Not faster than cold starts and DB connection limits. Spike-test it. |
| "Queues fix overload" | An unbounded queue moves the outage and adds latency. Bound it, shed load. |

## Red Flags - STOP

- An infrastructure change for scale with no load-test result attached
- A remote call without a timeout; retries nested in several layers
- Pool sizes that multiply past the DB connection limit at max instances
- Queue alerts on depth only
- A load test against production or a real third party without approval
- "Multi-region" without an SLO, residency law or latency measurement behind it

## Quick Reference

| Problem | First move |
|---|---|
| Slow endpoint | EXPLAIN + index (`data-modeling`) |
| DB connection errors | Pooler, smaller pools, count instances x pool |
| Read-heavy hot data | HTTP/CDN cache, then app cache with invalidation contract |
| Spiky background work | Queue with bounds, age alert, backpressure |
| Flaky third party | Timeout + jittered retry (idempotent) + breaker + bulkhead + fallback |
| Overload | Rate limits, load shedding 503 + Retry-After |
| Huge append-only table | Time partitioning |
| Cost creeping | Cost per request dashboard, right-size from load tests |

## Integration

- **Before:** `writing-prds` (numbers), `backend-architecture` (shape), `data-modeling` (indexes, query shapes)
- **During:** `performance-optimization` (profiling loop), `operations-sre` (SLOs, alerts, dashboards), `api-design` (429/503 contracts)
- **After:** `verification-before-completion` (before/after numbers), `shipping-releases` (pre-launch load and spike tests)
- **Related:** `building-ai-features` (token cost and latency budgets), `threat-modeling` (DoS threats)
- **Shared assets:** `../superskill/templates/rfc.md` (capacity section), `../superskill/templates/adr.md` (sharding/multi-region), `../superskill/templates/report.md` (before/after)
- **References:** `references/capacity-math.md` (worked estimates: QPS, storage, connections, queue sizing, cost), `references/resilience-patterns.md` (code: retries, breaker, bulkhead, shedding, rate limiter, deadline propagation)

Rationalization-table and red-flag format adapted from obra/superpowers test-driven-development (MIT).
