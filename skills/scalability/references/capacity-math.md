# Capacity Math - Worked Examples

Purpose: get the order of magnitude right in ten minutes, write the inputs down, and know which number to measure next. Every input is an assumption until a load test or production metric replaces it - mark each with its source.

## Useful constants (round numbers)

| Quantity | Value for mental math |
|---|---|
| Seconds per day | 86,400 ~ 10^5 |
| Seconds per month | ~2.6M ~ 2.5 x 10^6 |
| Requests/day at 1 QPS | ~86k |
| 1M requests/day | ~12 avg QPS |
| Bytes per UUID / bigint / timestamptz | 16 / 8 / 8 |
| Postgres row overhead | ~24 bytes header + alignment; estimate rows at 1.2-1.5x raw column size |
| Index size | rule of thumb 20-50% of table size per non-trivial index; measure with `pg_relation_size` |
| Availability 99.9% | ~43 min downtime per 30 days |
| Availability 99.99% | ~4.3 min per 30 days |

## Example 1 - B2B SaaS API

Inputs (source: PRD + analytics from a similar product):
- 2,000 tenants x 15 active users = 30k DAU
- 60 API requests per user per day (SPA with list + detail views)
- Peak factor 6 (business hours, Monday mornings)
- Write share 15%

```
daily requests = 30,000 x 60          = 1.8M
avg QPS        = 1.8M / 86,400        ~ 21
peak QPS       = 21 x 6               ~ 125
peak write QPS = 125 x 0.15           ~ 19
```

Latency target p95 300 ms. Load test shows one 1-vCPU instance holds 80 QPS at p95 250 ms.

```
instances = 125 / 80 = 1.6 -> 2, plus N+1 -> 3 instances
in flight (Little's Law) = 125 x 0.25 s ~ 31 concurrent requests across the fleet
```

DB connections: 3 instances x pool 10 = 30 connections, well under a small managed Postgres limit (often ~100; check your plan). Conclusion: MVP tier. No cache, no replicas. Spend the effort on indexes and an average-load test.

## Example 2 - Storage growth

Event table: 19 write QPS at peak, ~6 average; each row ~ 300 bytes raw.

```
rows/day     = 6 x 86,400             ~ 520k
raw/day      = 520k x 300 B           ~ 156 MB
with overhead (x1.4 rows, +2 indexes ~ +60%) ~ 156 x 1.4 x 1.6 ~ 350 MB/day
per year     ~ 128 GB
```

Decisions this drives: retention policy (keep 90 days hot = ~32 GB), time partitioning by month (drop old partitions instead of `DELETE`), backup size and restore time (measure the restore - `data-modeling`).

## Example 3 - Connection budget with serverless

Serverless functions scale to 200 concurrent executions during a spike; each opens a pool of 5.

```
200 x 5 = 1,000 connections  >>  Postgres limit ~100-500
```

Result without a pooler: connection errors exactly at peak. Fixes, in order: pool size 1 per function instance; a transaction-mode pooler (PgBouncer or the provider's pooled endpoint) or an HTTP-based DB driver; a concurrency cap on the function. Recompute after the fix: max concurrency x 1 <= pooler client limit; pooler server pool <= DB limit minus reserve for migrations and admin.

## Example 4 - Queue sizing

PDF generation jobs: arrive at up to 20/s during month-end for 30 minutes; each takes 1.5 s of CPU; downstream storage is not the limit.

```
work arriving   = 20 jobs/s x 1.5 s     = 30 worker-seconds per second -> need 30 concurrent workers to keep up
with 10 workers = 10 / 1.5              ~ 6.7 jobs/s processed
backlog growth  = 20 - 6.7              ~ 13.3 jobs/s
after 30 min    = 13.3 x 1,800          ~ 24k jobs backlog
drain time      = 24k / 6.7             ~ 60 min after the spike ends
max queue age   ~ 60+ min
```

If the product promise is "PDF within 5 minutes", 10 workers fail it. Options: 30+ workers during month-end (autoscale on queue age), make jobs cheaper, or change the promise with the PM. Alert threshold: queue age > 5 min.

## Example 5 - Rate-limit sizing

Public API, 500 customers. Fair-use: each may burst to 20 req/s, sustained 5 req/s. Worst case: 10% burst simultaneously.

```
burst load = 50 x 20 = 1,000 req/s   vs   fleet capacity measured at 400 req/s
```

The limit alone does not protect the fleet. Add a global admission limit with load shedding at ~350 req/s (503 + Retry-After) and per-tenant token buckets (capacity 20, refill 5/s). Recheck when customer count doubles.

## Example 6 - LLM feature cost

Assistant: 5,000 DAU x 8 requests/day; average 3,000 input tokens (system + retrieved context) and 400 output tokens; prices taken from the provider's current price page (do not use remembered prices).

```
requests/month     = 5,000 x 8 x 30          = 1.2M
input tokens/month = 1.2M x 3,000            = 3.6B
output tokens/month= 1.2M x 400              = 480M
cost/month         = 3.6B x in_price + 480M x out_price   (prices per token from the price page)
```

Levers to recompute: prompt caching of the stable prefix (system prompt + tools) where supported, fewer retrieved chunks (3,000 -> 1,800 tokens), a smaller model for routing, per-user daily caps. Record cost per request and per active user in the RFC (`building-ai-features`).

## Example 7 - Availability math for dependencies

A request synchronously calls the DB (99.95%), an auth service (99.9%) and a third-party tax API (99.5%).

```
serial availability ~ 0.9995 x 0.999 x 0.995 ~ 0.9935  ->  ~99.35%  (~4.7 h downtime / 30 days)
```

The tax API caps you below a 99.9% SLO. Options: cache tax rates with a fallback, compute asynchronously, or accept a lower SLO in writing.

## Template for the RFC

```
## Capacity estimate
| Input | Value | Source |
| DAU | 30k | PRD 3.2 |
| Requests/user/day | 60 | analytics of similar product |
| Peak factor | 6 | assumption - verify after launch |
| Write share | 15% | contract operations mix |
| Safe QPS/instance @ p95 300ms | 80 | load test 2026-11-28 |

Peak QPS ~125, write ~19; 3 instances; 30 DB connections; storage +128 GB/yr (90-day hot retention).
Tier: MVP. Next measurement: production peak factor after 4 weeks.
```
