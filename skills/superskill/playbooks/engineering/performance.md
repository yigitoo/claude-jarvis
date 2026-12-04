# Performance

## Purpose / When to use

Make things measurably faster - and keep them fast - by profiling first and changing one thing at a time with evidence. Use it when a perf budget is missed (CWV, p95, bundle size), when users or metrics report slowness, before a launch that changes load or page weight, and when reviewing a change that touches a hot path.

Budgets and CWV thresholds live in `playbooks/frontend/frontend.md` (section 4); latency SLOs, load tests and scaling in `playbooks/backend/scalability.md`; indexes in `playbooks/backend/data.md`. This playbook is the **method** for finding and fixing the slow part. It is `playbooks/engineering/debugging.md` applied to speed: the "bug" is a number over budget.

```
IRON LAW: NO OPTIMIZATION WITHOUT A PROFILE.
Measure -> hypothesis -> change ONE thing -> measure again, same conditions.
If you can't show the before and after numbers, you didn't optimize - you edited.
```

## The loop

```
1. MEASURE     - reproduce the slowness with a number: metric, conditions, tool, N runs
2. PROFILE     - find where the time/bytes actually go (flame graph, waterfall, query plan)
3. HYPOTHESIZE - "X is slow because Y; changing Z should cut it by about N"
4. CHANGE      - one change, smallest that tests the hypothesis
5. MEASURE     - same conditions, same N; compare medians/percentiles, not single runs
6. KEEP/REVERT - kept only if it beats noise and doesn't break correctness; else revert
7. GUARD       - add a budget/regression check so it stays fixed
```

Record each iteration in the report (perf log below). Stop when the budget is met with headroom - perfection past the budget is cost without value.

### Measurement hygiene

- Fix the conditions: same machine/instance size, build mode (production), data volume, cache state (cold and warm separately), network/CPU throttling for frontend.
- Several runs; report median and p95 (or p75 for CWV), plus spread. A 3% change inside 10% noise is noise.
- Warm up JITs and caches before timing backend micro-benchmarks; beware dead-code elimination in micro-benchmarks.
- Profile production builds; dev builds (React dev mode, debug flags) lie.

## Frontend

### Lab vs field data

| | Field (real users) | Lab (synthetic) |
|---|---|---|
| Source | CrUX / PageSpeed Insights field section, your RUM via the `web-vitals` library | Lighthouse, WebPageTest, Chrome DevTools Performance panel |
| Truth for | Whether users actually have a good experience (CWV are judged at the 75th percentile) | Debugging and regression detection under fixed conditions |
| INP | Measured from real interactions | Not measurable without interaction; use Total Blocking Time as a proxy and trace interactions in DevTools |

Fix what field data says is bad; use lab tools to find why. Thresholds (LCP <= 2.5 s, INP <= 200 ms, CLS <= 0.1 for "good") are in `frontend.md`.

### Tools

- **Chrome DevTools Performance panel**: record load and interactions; long tasks, layout shifts, LCP element, interaction breakdown (input delay / processing / presentation).
- **Lighthouse** (DevTools, CLI, or Lighthouse CI in pipelines) for lab scores and audits; **WebPageTest** for real devices/locations, filmstrips, waterfalls and A/B comparisons.
- **Bundle analysis**: the bundler's analyzer (e.g. `rollup-plugin-visualizer`, `webpack-bundle-analyzer`, the framework's analyzer) or `source-map-explorer`.

### Levers (in rough order of payoff)

- **Bundle budgets**: set initial-route JS (gzipped/brotli) and per-route budgets; enforce in CI (`size-limit` or bundler budget config). Check new dependencies' cost before adding (bundlephobia-style check); prefer native APIs and smaller libs.
- **Code splitting**: by route; lazy-load heavy components (editors, charts, maps) on interaction or visibility; avoid barrel files that defeat tree shaking.
- **Rendering**: server render/stream above-the-fold content; avoid client-side request waterfalls (fetch in parallel, at the route/loader level).
- **Images**: responsive `srcset`/`sizes`, modern formats (AVIF/WebP), explicit `width`/`height`, lazy-load below the fold, **never** lazy-load the LCP image; give it `fetchpriority="high"`.
- **Fonts**: few families/weights, subset, `woff2`, self-host, preload the critical one, `font-display: swap` or `optional`, size-adjusted fallback to cut CLS.
- **Third parties**: audit tags; load after interaction or via `defer`; each one has an owner and a measured cost.
- **INP**: break long tasks (yield to the main thread), keep handlers light, move heavy work to workers, avoid layout thrashing, virtualize long lists, debounce expensive input handlers.
- **CLS**: reserve space for images, ads, embeds and async content; no inserting content above existing content.
- **Caching**: immutable hashed assets with long `Cache-Control`; CDN for static; HTTP caching for API GETs where safe.

## Backend

### Profile first

| Stack | CPU profiling / flame graphs | Allocation / memory |
|---|---|---|
| Node.js | `node --cpu-prof` (open in DevTools), `0x`, Clinic.js | `--heap-prof`, heap snapshots in DevTools |
| Go | `pprof` (`net/http/pprof`, `go test -cpuprofile`) | `pprof` heap/allocs |
| Python | `py-spy` (sampling, attach to running process), `cProfile` | `tracemalloc`, `memray` |
| JVM | async-profiler, JDK Flight Recorder | JFR allocation profiling |
| Rust | `cargo flamegraph` / `perf` | `heaptrack`, `dhat` |
| Any (Linux) | `perf` + flame graphs (Brendan Gregg) | - |

Plus **distributed traces** (`operations.md`): the trace shows which span dominates a slow request before you profile a single process. Many slow endpoints are waiting (DB, network, locks), not computing - a CPU profile of a waiting process shows little.

### Common culprits

- **N+1 queries**: one query per item in a list. Detect with query counts per request in tests/logs (assert a max) or trace span counts. Fix with joins, batched `WHERE id IN (...)`, DataLoader-style batching, or eager loading in the ORM.
- **Missing/wrong index**: read the plan. Postgres: `EXPLAIN (ANALYZE, BUFFERS) <query>` - look for sequential scans on big tables, row-estimate vs actual mismatch (stale stats -> `ANALYZE`), sorts spilling to disk, nested loops over many rows. MySQL 8: `EXPLAIN ANALYZE`. Find top offenders with `pg_stat_statements` (total time, not only mean). Run EXPLAIN ANALYZE on a copy - it executes the query.
- **Over-fetching**: `SELECT *`, unbounded lists (always paginate), big JSON blobs, serializing whole object graphs.
- **Chatty remote calls**: sequential calls that could be parallel or batched; missing connection reuse/keep-alive; no pooling.
- **Allocations and GC pressure**: allocating in hot loops, string concatenation in loops, large intermediate copies; reuse buffers, stream instead of loading whole files.
- **Lock contention**: long transactions, hot rows (counters), global mutexes; shorten transactions, shard counters, use queues.
- **Sync work on the request path**: email, image processing, webhooks -> background jobs (`architecture.md`).
- **Cold starts** (serverless): bundle size, lazy initialization, provisioned concurrency for latency-critical paths.

## Perf regression tests in CI

- **Frontend**: Lighthouse CI with assertions on key routes (performance score, LCP, TBT, CLS, resource sizes); bundle size check (`size-limit`) that fails the PR over budget and comments the diff.
- **Backend**: query-count assertions in integration tests for list endpoints (catches N+1 forever); micro-benchmarks for hot functions (Go `testing.B`, Rust `criterion`, `pytest-benchmark`, JS `tinybench`/Vitest bench, JMH) compared against the main-branch baseline with a noise threshold; a short k6 smoke/average-load test on staging with p95 thresholds (`scalability.md`).
- CI runners are noisy: compare relative to a baseline run on the same runner type, use thresholds (e.g. fail only over 10-15% regression, tuned to your observed noise), and repeat before failing. Keep long benchmarks nightly, not per PR.
- A perf regression that blocks a PR needs the same evidence standard as a fix: numbers before/after.

## Perf log (put in the report)

```
Target:     GET /projects p95 <= 300 ms at 100 rps (staging, 1M rows)
Baseline:   p95 820 ms (k6, 5 runs, median of p95s), 41 queries/request
Profile:    trace: 38 x SELECT members WHERE project_id=? (N+1)
Hypothesis: batching member load removes ~37 queries, p95 -> ~250 ms
Change:     eager-load members in one IN query (commit abc123)
Result:     p95 240 ms, 4 queries/request; tests green
Guard:      query-count assertion <= 5 in projects.list test; k6 threshold p(95)<300
```

## Checklist

- [ ] Slowness reproduced with a number under fixed, written conditions
- [ ] Profile/trace/plan identifies where the time goes (attached)
- [ ] One change per iteration; before/after numbers with N runs
- [ ] Correctness tests still green; no caching added without invalidation rule
- [ ] Budget met with headroom; guard added in CI
- [ ] Field data (RUM/CrUX or production metrics) checked after release

## Red flags

| Thought | Reality |
|---|---|
| "I know what's slow" | Then the profile will confirm it in two minutes. Profile first. |
| "Lighthouse is 100, we're fast" | Lab on a fast machine. Check field data at p75 on mobile. |
| "Let's add a cache" | Profile first; caching a slow query hides an index you need and adds invalidation bugs. |
| "I made several tweaks and it's faster" | Which one helped? Which one hurt? One change per measurement. |
| "One run shows 20% faster" | Noise. Several runs, compare distributions. |
| "Micro-optimize this loop" | If it's 2% of the flame graph, the max win is 2%. Fix the widest bar. |
| "Rewrite it in a faster language" | Most slowness is I/O, queries and payload size. Measure where time goes. |
| "We'll check performance before launch" | Regressions pile up silently. Budgets in CI now. |

## Outputs

- Perf log with before/after numbers in the work-order report; profiles/plans attached or linked; CI budgets (bundle size, Lighthouse CI, query counts, benchmark baselines)

## Related

- `playbooks/frontend/frontend.md` (CWV budgets), `playbooks/frontend/mobile.md`, `playbooks/backend/scalability.md`, `playbooks/backend/data.md`, `playbooks/backend/operations.md`
- `playbooks/engineering/debugging.md`, `playbooks/engineering/verification.md`, `playbooks/engineering/code-review.md` (performance lens)
