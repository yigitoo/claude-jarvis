# Frontend performance

Part of `performance-optimization`. Read when the slow thing runs in a browser: page load, interactions, layout stability, bundle size. Budgets and thresholds are owned by `frontend-architecture`; this file is the toolbox.

## Core Web Vitals (Google, "good" thresholds at the 75th percentile of page loads)

| Metric | Measures | Good | Needs improvement | Poor |
|---|---|---|---|---|
| LCP - Largest Contentful Paint | Loading: when the main content is visible | <= 2.5 s | <= 4.0 s | > 4.0 s |
| INP - Interaction to Next Paint | Responsiveness of all interactions (replaced FID in March 2024) | <= 200 ms | <= 500 ms | > 500 ms |
| CLS - Cumulative Layout Shift | Visual stability | <= 0.1 | <= 0.25 | > 0.25 |

Supporting lab metrics: TTFB (server + network), FCP, TBT (Total Blocking Time - the lab proxy for INP).

## Field vs lab

| | Field (real users) | Lab (synthetic) |
|---|---|---|
| Sources | CrUX (PageSpeed Insights field section, CrUX dashboard/API), your RUM via the `web-vitals` library | Lighthouse (DevTools, CLI, Lighthouse CI), WebPageTest, DevTools Performance panel |
| Truth for | Whether users actually have a good experience (p75, split mobile/desktop) | Debugging and regression detection under fixed conditions |
| INP | Real interactions | Needs scripted interactions; use TBT as a proxy and trace interactions manually |

Fix what field data says is bad; use lab tools to find why. CrUX only covers pages/origins with enough traffic; low-traffic apps need their own RUM.

```ts
// RUM: report CWV to your analytics (attribution build tells you WHICH element/interaction)
import { onCLS, onINP, onLCP } from 'web-vitals/attribution';
const send = (m: { name: string; value: number; rating: string; attribution: unknown }) =>
  navigator.sendBeacon('/rum', JSON.stringify({ name: m.name, value: m.value, rating: m.rating, attribution: m.attribution, page: location.pathname }));
onLCP(send); onINP(send); onCLS(send);
```

## Diagnosing with DevTools (Performance panel)

1. Production build; Incognito (no extensions); CPU throttling 4x and a mobile network preset for "typical phone".
2. Record a reload for LCP/CLS; record the interaction for INP.
3. Read: the LCP marker and its element; long tasks (> 50 ms, red corners) on the main thread; layout-shift clusters; for interactions the split into **input delay / processing time / presentation delay**.
4. Bottom-up / call tree on the long task: which function, which script (yours or third party)?
5. Network track: is the LCP resource discovered late (only after JS runs)? Request chains (waterfall depth)?

## LCP levers

- **Discoverability:** the LCP image must be in the initial HTML (not injected by JS, not a CSS background discovered late). `<img src=... fetchpriority="high">`; never `loading="lazy"` on it; `<link rel="preload" as="image" imagesrcset=... imagesizes=...>` if it must be discovered early.
- **TTFB:** cache HTML at the CDN where possible, stream server rendering, avoid server-side request waterfalls, keep DB work off the critical path.
- **Render-blocking resources:** inline critical CSS or keep CSS small; `defer`/`async` scripts; no synchronous third-party tags in `<head>`.
- **Server render or statically generate** above-the-fold content instead of fetching it client-side after hydration.
- **Images:** responsive `srcset`/`sizes`, AVIF/WebP, right dimensions (no 4000 px image in a 400 px slot), image CDN.
- **Fonts:** few families/weights, `woff2`, subset, self-host, preload the one used above the fold, `font-display: swap` (or `optional` when layout stability matters more than the brand font), size-adjusted fallback (`size-adjust`, `ascent-override`) to cut CLS.

## INP levers

- **Break up long tasks:** yield to the main thread between chunks (`await scheduler.yield()` where supported, else `await new Promise(r => setTimeout(r, 0))`); do the visible update first, deferred work after.
- **Keep handlers light:** move heavy computation to a Web Worker; debounce expensive input handlers; avoid synchronous `localStorage` and large `JSON.parse` in handlers.
- **Rendering cost:** avoid re-rendering large trees on each keystroke (state colocation, memoization where a profile shows it, `useDeferredValue`/`startTransition` in React for non-urgent updates); virtualize lists past a few hundred rows.
- **Layout thrashing:** do not interleave DOM reads (`offsetHeight`, `getBoundingClientRect`) and writes in loops; batch reads, then writes.
- **Third parties:** chat widgets, tag managers and A/B tools often own the long tasks. Load after interaction or idle; each has an owner and a measured cost.
- **CSS `content-visibility: auto`** for long off-screen sections.

## CLS levers

- Width/height (or `aspect-ratio`) on images, video, iframes, ads and embeds.
- Reserve space for late content (banners, consent, async widgets) or render them in overlays that do not push content.
- Never insert content above existing content except in response to user input.
- Animate with `transform`/`opacity`, not `top`/`height`.
- Font fallbacks matched in metrics (above).

## Bundle and JS levers

- **Budgets per route** (initial JS gzipped/brotli) enforced in CI (`size-limit` or bundler budgets).
- **Analyze:** `rollup-plugin-visualizer` (Vite/Rollup), `webpack-bundle-analyzer`, `@next/bundle-analyzer`, or `npx source-map-explorer dist/**/*.js`.
- **Route-level code splitting;** lazy-load heavy components (editors, charts, maps, date pickers) on interaction or visibility.
- **Tree shaking:** import from specific modules, avoid barrel files that pull in everything, check `sideEffects` in `package.json`.
- **Dependency diet:** check a package's cost before adding it; prefer platform APIs (`Intl`, `fetch`, `URL`, `structuredClone`) and smaller libraries; deduplicate versions (`npm ls <pkg>`).
- **Ship modern JS** to modern browsers; drop unnecessary polyfills.
- **Hydration cost:** server components / islands / partial hydration where the framework supports it; avoid hydrating static content.

## Data fetching

- Fetch in parallel at the route/loader level; no component-level request waterfalls (parent fetch -> render -> child fetch).
- Cache server state in a query cache with sensible `staleTime`; prefetch on hover/intent for likely next pages.
- Paginate and request only needed fields; compress responses (brotli/gzip).
- HTTP caching: hashed static assets `Cache-Control: public, max-age=31536000, immutable`; HTML short or `no-cache` with revalidation; CDN for static and cacheable API GETs.

## Mobile specifics

Mid-range Android on 4G is the realistic baseline: CPU is 4-6x slower than a dev laptop. Test with throttling and on a real device when possible (`mobile-and-pwa`).

## Guarding in CI

```jsonc
// .size-limit.json - fail the PR when the initial route grows
[{ "path": "dist/assets/index-*.js", "limit": "170 kB", "gzip": true }]
```

```js
// lighthouserc.js - assert lab budgets on key routes (median of 3 runs)
module.exports = {
  ci: {
    collect: { url: ['http://localhost:4173/', 'http://localhost:4173/pricing'], numberOfRuns: 3 },
    assert: {
      assertions: {
        'largest-contentful-paint': ['error', { maxNumericValue: 2500 }],
        'total-blocking-time': ['error', { maxNumericValue: 200 }],
        'cumulative-layout-shift': ['error', { maxNumericValue: 0.1 }],
      },
    },
  },
};
```

Lab budgets on CI hardware are not field CWV; tune numbers to your runner and treat them as regression detectors.
