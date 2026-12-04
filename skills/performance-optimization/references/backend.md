# Backend performance

Part of `performance-optimization`. Read when the slow thing is a server, worker, query, job or CLI. SLOs, load testing and capacity planning are owned by `scalability`; indexes and schema by `data-modeling`; traces and dashboards by `operations-sre`.

## Start from a trace, then profile

A distributed trace (OpenTelemetry) shows which span dominates a slow request before you profile a single process. Many slow endpoints are **waiting** (DB, network, locks, queues), not computing - a CPU profile of a waiting process shows little. Decide first: is the time on-CPU or off-CPU?

| Stack | CPU profiling / flame graphs | Allocation / memory |
|---|---|---|
| Node.js | `node --cpu-prof app.js` (open the `.cpuprofile` in DevTools), `0x`, Clinic.js (`clinic flame`, `clinic doctor`) | `node --heap-prof`, heap snapshots in DevTools (`--inspect`) |
| Python | `py-spy record -o profile.svg --pid <pid>` (sampling, attaches to running processes), `cProfile` + `snakeviz` | `tracemalloc`, `memray` |
| Go | `pprof` (`import _ "net/http/pprof"`, `go tool pprof -http=:8080 profile`), `go test -cpuprofile` | `pprof` heap / allocs |
| JVM | async-profiler, JDK Flight Recorder (JFR) | JFR allocation profiling, heap dumps (Eclipse MAT) |
| Rust | `cargo flamegraph`, `perf` | `heaptrack`, `dhat` |
| Any Linux | `perf record -g` + Brendan Gregg's FlameGraph scripts; off-CPU analysis with eBPF tools | - |

Reading a flame graph: width = share of samples; look for the widest plateaus near the top that are *your* code; ignore color. Off-CPU time (waiting on I/O, locks) needs off-CPU profiling or traces.

## Common culprits and fixes

### N+1 queries

One query per item in a list. Detect with query counts per request (ORM logging in tests, trace span counts). Fix with a join, a batched `WHERE id = ANY($1)` / `IN (...)`, ORM eager loading (`include`, `select_related`/`prefetch_related`, `preload`), or a DataLoader for GraphQL. Guard forever with a query-count assertion:

```ts
test('GET /projects runs a bounded number of queries', async () => {
  await seedProjects(50, { membersEach: 5 });
  const queries = captureQueries(db);              // e.g. Prisma $on('query'), knex 'query' event, pg wrapper
  await app.inject({ method: 'GET', url: '/projects' });
  expect(queries.count()).toBeLessThanOrEqual(5);  // independent of the number of projects
});
```

### Missing or wrong index; bad plan

Read the plan on a copy with realistic data (EXPLAIN ANALYZE *executes* the query):

```sql
EXPLAIN (ANALYZE, BUFFERS) SELECT ... ;
```

Look for: `Seq Scan` on large tables with a selective filter; estimated rows far from actual rows (stale statistics -> `ANALYZE table`; correlated columns -> extended statistics); `Sort` with `external merge Disk`; nested loops over many outer rows; `Rows Removed by Filter` in the millions. Find the top offenders by **total** time, not mean:

```sql
-- requires the pg_stat_statements extension (Postgres 13+ column names)
SELECT calls, round(total_exec_time) AS total_ms, round(mean_exec_time, 1) AS mean_ms, rows, left(query, 120)
FROM pg_stat_statements ORDER BY total_exec_time DESC LIMIT 20;
```

MySQL 8: `EXPLAIN ANALYZE`, `performance_schema` / `sys.statement_analysis`. Composite index column order follows equality filters first, then range/sort columns. Create indexes on big Postgres tables with `CREATE INDEX CONCURRENTLY` (outside a transaction) - see `data-modeling`.

### Over-fetching

`SELECT *` on wide rows, unbounded lists (always paginate - keyset/cursor pagination for deep pages instead of large `OFFSET`), serializing whole object graphs, large JSON blobs read on every request. Select the columns the response needs.

### Chatty remote calls

Sequential calls that could be parallel (`Promise.all`, `asyncio.gather`, errgroup) or batched; no keep-alive / connection reuse; no connection pool, or a pool smaller than concurrency (requests queue for connections - visible as gaps in traces); missing timeouts turning a slow dependency into a pile-up.

### Allocation and GC pressure

Allocating in hot loops, string concatenation in loops, large intermediate arrays (`map().filter().map()` over millions), reading whole files instead of streaming, unbounded in-memory caches. Reuse buffers, stream, bound caches (LRU with max size and TTL).

### Lock contention

Long transactions, hot rows (a single counter row updated by every request), global mutexes, `SELECT ... FOR UPDATE` held across network calls. Shorten transactions, never call external services inside them, shard counters or aggregate asynchronously, queue writes.

### Work on the request path that does not need to be there

Emails, webhooks, image/video processing, PDF generation, LLM calls whose result is not needed for the response -> background jobs with retries (`backend-architecture`). Return 202 with a status resource when the client must wait.

### Algorithmic complexity

O(n^2) on user-sized data (nested `find`/`includes` inside a loop -> build a `Map`/`Set` first), regexes with catastrophic backtracking on user input, repeated sorting, recomputing derived data per request instead of storing it.

### Serialization

JSON encoding of large payloads can dominate CPU. Trim payloads, paginate, use streaming serializers for exports, and compress at the edge.

### Cold starts (serverless)

Bundle size, top-level initialization of heavy SDKs, VPC/network setup. Lazy-initialize rarely used clients, trim dependencies, use provisioned/minimum instances for latency-critical paths.

## Caching - last, not first

Add a cache only after the profile shows repeated expensive work that cannot be made cheap (index, query shape, batching). Every cache needs, in writing:

- **Key** (including tenant/user and every input that changes the result - forgetting the tenant is a data leak).
- **TTL and invalidation rule** (which writes invalidate which keys; who owns it).
- **Stampede protection** for hot keys (request coalescing, early refresh, jitter).
- **Failure mode** (cache down -> fall back to the source with a timeout, not an outage).
- **Measured hit rate** after release.

Layers, cheapest first: HTTP caching headers/CDN for public GETs -> in-process memoization for immutable data -> shared cache (Redis) for cross-instance data -> materialized views / precomputed tables for heavy aggregates.

## Benchmarks that mean something

```go
func BenchmarkScore(b *testing.B) {
    leads := fixtureLeads(1000)
    b.ResetTimer()
    for i := 0; i < b.N; i++ {
        sink = Score(leads)        // assign to a package-level sink so the compiler keeps the work
    }
}
// compare: go test -bench=Score -count=10 > new.txt; benchstat old.txt new.txt
```

Same machine, several counts, a statistical comparison (`benchstat`, criterion's built-in analysis, `pytest-benchmark compare`), and realistic input sizes. A micro-benchmark win that does not move the endpoint p95 is not a win.

## Load verification

After a fix on a hot endpoint, confirm under load with k6 (or the team's tool) against staging, same scenario as the baseline:

```js
// k6: fail the run when p95 or error rate breach the target
export const options = {
  scenarios: { steady: { executor: 'constant-arrival-rate', rate: 100, timeUnit: '1s', duration: '5m', preAllocatedVUs: 50 } },
  thresholds: { http_req_duration: ['p(95)<300'], http_req_failed: ['rate<0.01'] },
};
```

Capacity planning, soak and stress tests belong to `scalability`.
