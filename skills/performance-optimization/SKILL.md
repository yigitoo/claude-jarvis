---
name: performance-optimization
description: Use when a page, endpoint, query, job or build is slow or over a performance budget (Core Web Vitals, p95 latency, bundle size, memory, cost), when users or metrics report slowness, before a launch that changes load or page weight, when reviewing a change on a hot path, or when someone proposes a cache, a rewrite or a "quick optimization" without numbers.
---

# Performance Optimization

## Overview

Make things measurably faster, and keep them fast, by profiling first and changing one thing at a time with before/after numbers. This is `systematic-debugging` applied to speed: the "bug" is a number over budget.

**Core principle:** if you cannot show the before and after numbers under the same conditions, you did not optimize - you edited.

## When to use

- A budget is missed: LCP/INP/CLS, p95/p99 latency, throughput, bundle size, memory, cloud cost.
- Users, support or monitoring report slowness.
- Before a launch that changes traffic, payload or page weight.
- Reviewing a diff on a hot path (the performance lens of `code-review`).

**Not for:** setting the budgets (`frontend-architecture` owns CWV and bundle budgets; `scalability` owns SLOs, load tests and capacity), or choosing infrastructure (`backend-architecture`, `choosing-a-stack`). This skill is the method for finding and fixing the slow part.

## The Iron Law

```
NO OPTIMIZATION WITHOUT A PROFILE.
Measure -> hypothesis -> change ONE thing -> measure again, same conditions.
```

## The loop

Create a todo per step for each iteration.

```
1. MEASURE     reproduce the slowness as a number: metric, conditions, tool, N runs
2. PROFILE     find where time/bytes actually go: flame graph, trace, waterfall, query plan
3. HYPOTHESIZE "X is slow because Y; changing Z should cut it by about N"
4. CHANGE      one change, the smallest that tests the hypothesis
5. MEASURE     same conditions, same N; compare medians and percentiles, not single runs
6. KEEP/REVERT keep only if it beats the noise AND correctness tests stay green; otherwise revert
7. GUARD       add a budget or regression check in CI so it stays fixed
```

Stop when the budget is met with headroom. Speed past the budget is cost without value.

### Measurement hygiene

- **Fix conditions and write them down:** machine/instance size, production build, data volume, cold vs warm cache (measure separately), CPU/network throttling for frontend, concurrency for backend.
- **Several runs** (5+ for lab page loads, more for micro-benchmarks); report median and p95 (p75 for CWV field data) and the spread. A 3% change inside 10% noise is noise.
- **Production builds only.** Dev builds (React development mode, debug flags, unminified bundles, source-map-heavy) lie.
- **Warm up** JITs and caches for backend micro-benchmarks; guard against dead-code elimination (consume results).
- **Same environment for before and after.** Laptop "before" vs CI "after" is not a comparison.
- **Amdahl's law:** if a span is 5% of the total, the maximum win from optimizing it is 5%. Fix the widest bar first.

## Before you touch code: five questions

1. **Which user-visible number is over budget, by how much, for whom?** ("p75 mobile LCP on /pricing, 3.4 s vs 2.5 s" - not "the site is slow".)
2. **Is it real in the field, or only in a lab run?** Check RUM/CrUX/production metrics before optimizing a lab artifact.
3. **Did it regress, or was it always like this?** A regression has a commit - find it (`git bisect run` with a benchmark or query-count test) instead of re-optimizing.
4. **Is the time on-CPU or waiting?** A trace answers this in one look and decides which profiler to use.
5. **What is the cheapest change that could plausibly hit the budget?** Index before cache, batch before parallelize, delete work before speeding it up.

## Where to look first

| Symptom | First tool | Usual culprit |
|---|---|---|
| Slow page load (LCP) | DevTools Performance panel / WebPageTest waterfall | LCP image lazy-loaded or late-discovered, render-blocking JS/CSS, slow TTFB, client-side data waterfall |
| Janky interactions (INP) | DevTools Performance, interaction track | Long tasks in handlers, heavy re-renders, layout thrashing, third-party scripts |
| Content jumps (CLS) | Performance panel layout-shift track | Images/embeds without dimensions, late banners, web fonts swapping |
| Big bundle | Bundle analyzer / `source-map-explorer` | One heavy dependency, barrel imports defeating tree shaking, no route splitting |
| Slow endpoint | Distributed trace, then profiler | N+1 queries, missing index, sequential remote calls, no pooling |
| Slow query | `EXPLAIN (ANALYZE, BUFFERS)`, `pg_stat_statements` | Sequential scan, bad estimate (stale stats), sort spilling to disk |
| High CPU | CPU profile / flame graph | Hot loop, serialization, regex backtracking, O(n^2) on user data |
| Memory growth | Heap snapshots over time | Unbounded caches/maps, listeners not removed, closures retaining large objects |
| Slow test suite / build | Per-test timing, build profile | Real network/sleeps in tests, no parallelism, cache misses |
| High LLM latency/cost | Trace spans per call, token counts | Oversized prompts, sequential calls, no streaming, no caching (`building-ai-features`) |

Detailed levers: `references/frontend.md` (CWV, bundles, images, fonts, rendering) and `references/backend.md` (profilers per language, queries, N+1, caching, concurrency, memory).

## Worked example

```
Target:     GET /projects p95 <= 300 ms at 100 rps (staging, 1M rows)
Baseline:   p95 820 ms (k6, 5 runs, median of p95s; spread 790-860), 41 queries/request
Profile:    trace shows 38 x SELECT ... FROM members WHERE project_id = $1 (N+1); 85% of request time
Hypothesis: one batched member query removes ~37 round trips; p95 -> ~250 ms
Change:     load members with WHERE project_id = ANY($1) and group in memory (commit abc123)
Result:     p95 240 ms (spread 231-252), 4 queries/request; tests green
Guard:      integration test asserts <= 5 queries for GET /projects; k6 threshold p(95)<300 in the nightly run
```

**Bad version:** "Added Redis caching to /projects - feels much faster." No baseline, no profile, a new invalidation bug (members added to a project do not appear for 10 minutes), and the N+1 is still there for every cache miss.

### Second example (frontend)

```
Target:     /pricing LCP <= 2.5 s at p75 mobile (CrUX shows 3.4 s)
Baseline:   lab LCP 4.1 s median of 5 (Lighthouse, Moto G Power profile, 4x CPU, slow 4G), spread 3.9-4.4
Profile:    LCP element = hero <img>; Performance panel: image request starts at 2.2 s, after main.js
            executes - it is injected by a client component; also loading="lazy" on it
Hypothesis: server-render the hero <img> with fetchpriority="high", no lazy -> request starts < 0.5 s; LCP ~2.3 s
Change:     hero rendered in the server component, width/height set, fetchpriority="high" (commit d4e5f6)
Result:     lab LCP 2.2 s median of 5 (2.1-2.4); CLS unchanged 0.02; visual check at 375/1280 px ok
Guard:      Lighthouse CI assertion largest-contentful-paint <= 2500 ms on /pricing
Field:      CrUX p75 LCP re-checked after 28 days of data; RUM p75 watched weekly meanwhile
```

## Checklist before reporting a performance change

- [ ] Target, conditions and baseline written before changing code.
- [ ] Profile/trace/plan attached that shows where the time went.
- [ ] One change per measured iteration; reverted changes listed too.
- [ ] Before/after with N runs, median and p95 (or p75), spread.
- [ ] Correctness suite green after the change; caches have key, TTL, invalidation and owner.
- [ ] Guard added in CI; field metric named for post-release follow-up.

## CI guards (keep it fast)

| Guard | Catches | Notes |
|---|---|---|
| Bundle size check (`size-limit`, bundler budgets) | JS/CSS growth per route | Fail the PR over budget; comment the diff |
| Lighthouse CI assertions on key routes | Lab LCP, TBT, CLS, resource sizes | Median of 3+ runs; assert ranges, not perfect scores |
| Query-count assertions in integration tests | N+1 regressions forever | Cheap and deterministic - the best backend guard |
| Micro-benchmarks vs main baseline | Hot-function regressions | Go `testing.B`, Rust `criterion`, `pytest-benchmark`, Vitest `bench`/`tinybench`, JMH; same runner type; threshold tuned to observed noise (often 10-15%) |
| k6 smoke/load with thresholds on staging | p95/p99 and error-rate regressions | Nightly or pre-release, not per PR (`scalability`) |
| RUM / CrUX dashboards with alerts | Field regressions after release | `web-vitals` library to your analytics (`product-metrics`) |

CI runners are noisy: compare relative to a baseline on the same runner type, repeat before failing, keep long benchmarks out of the PR path. A perf regression that blocks a PR needs the same standard as a fix: numbers before and after.

## Perf log (put in the report)

```
Target:      <metric> <budget> under <conditions>
Baseline:    <value> (<tool>, <N runs>, median/p95, spread)
Profile:     <where the time/bytes go; attach flame graph / plan / waterfall>
Hypothesis:  <X slow because Y; Z should cut it by ~N>
Change:      <one change, commit>
Result:      <value, same conditions>; correctness tests: <green>
Kept/Reverted: <which, why>
Guard:       <CI check added>
Field check: <RUM/CrUX/production metric to watch after release>
```

## Common rationalizations

| Excuse | Reality |
|---|---|
| "I know what's slow" | Then the profile will confirm it in two minutes. Profile first. |
| "Lighthouse says 100, we're fast" | Lab on a fast machine. Check field data at p75 on mobile. |
| "Let's add a cache" | Profile first; a cache over a slow query hides the missing index and adds invalidation bugs. |
| "I made several tweaks and it's faster" | Which one helped, which one hurt? One change per measurement. |
| "One run shows 20% faster" | Noise until several runs say otherwise. |
| "Micro-optimize this loop" | If it is 2% of the flame graph, the max win is 2%. |
| "Rewrite it in a faster language" | Most slowness is I/O, queries and payload. Measure where time goes. |
| "We'll check performance before launch" | Regressions pile up silently. Budgets in CI now. |
| "It's fast on my machine" | Your machine is not a mid-range phone on 4G or a loaded DB. |
| "Memoize everything" | Memoization costs memory and complexity; apply where a profile shows repeated expensive work. |

## Red flags - STOP

- A performance change with no baseline number.
- Comparing a dev build, or different machines, before vs after.
- Two or more optimizations in one measurement.
- A cache without a written invalidation rule and owner.
- Correctness tests not re-run after an optimization.
- "Faster" in a report with no method, N or spread.

## Quick reference

| Need | Use |
|---|---|
| Field CWV | CrUX / PageSpeed Insights field section, RUM via `web-vitals` (p75) |
| Lab page profile | DevTools Performance, Lighthouse, WebPageTest |
| Bundle composition | Bundler analyzer, `source-map-explorer` |
| Endpoint breakdown | Distributed tracing (OpenTelemetry) |
| CPU profile | `node --cpu-prof`, `py-spy`, `pprof`, async-profiler, `perf` |
| Query plan | `EXPLAIN (ANALYZE, BUFFERS)` on a copy; `pg_stat_statements` for top offenders |
| Load | k6 with thresholds (`scalability`) |

## Integration

- **Budgets come from:** `frontend-architecture` (CWV, bundle), `scalability` (SLOs, load), `product-metrics` (RUM).
- **Method siblings:** `systematic-debugging` (same discipline), `test-driven-development` (query-count and benchmark guards are tests).
- **Data:** `data-modeling` (indexes, query shape), `operations-sre` (traces, production metrics).
- **After:** `verification-before-completion` (numbers as evidence), `code-review` (performance lens).
- **Shared assets:** `../superskill/templates/report.md` (perf log goes in Evidence).
- **References:** `references/frontend.md`, `references/backend.md`.
