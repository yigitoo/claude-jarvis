---
name: frontend-architecture
description: Use when building or reviewing any web frontend screen, route or app - wiring data from an API contract, choosing where state lives, building forms, handling loading/empty/error states, meeting Core Web Vitals or WCAG 2.2 AA, writing component or e2e tests, or adding i18n. Also when you notice fetched data copied into a global store, hand-typed API types, missing error states, flaky UI tests or "works on my laptop" performance claims. Gives the engineering rules for how the UI works; pairs with ui-taste for how it looks.
---

# Frontend Architecture

## Overview

The frontend is a typed client of a frozen contract plus a set of explicit UI states. Every piece of data has exactly one owner, every screen ships every state, and "done" means numbers: tests green, axe clean, Core Web Vitals inside budget.

**Core principle:** decide *who owns each piece of state* and *which states each view can be in* before writing a component. Most frontend bugs are a second source of truth or a state nobody designed.

This skill decides how the UI **works** (architecture, data, state, forms, a11y, tests, performance, i18n). How it **looks and moves** (component library, tokens, motion budget, anti-slop) is the `ui-taste` skill. Do both for every screen.

## When to Use

- Any frontend work order, new screen, new route or new app.
- Reviewing frontend code or a frontend PR.
- Symptoms: stale data after a mutation, filters lost on refresh, double submits, a blank page when one widget fails, flaky Playwright tests, CLS from late-loading content, "the backend will surely return this field".

**Not for:**
- Visual design, component-library choice, motion - use `ui-taste`.
- Native phone concerns (install, push, safe areas, stores) - use `mobile-and-pwa` (it builds on this skill).
- Designing the API itself - use `api-design`. You consume the contract; you do not invent it.

## The Iron Law

```
THE FRONTEND BUILDS AGAINST THE FROZEN CONTRACT, NEVER AGAINST GUESSES.
```

Every request, response, error shape and enum comes from `docs/superskill/contracts/`. Field missing or wrong? Report `NEEDS_CONTEXT` (or propose a contract change) - do not invent fields, do not "temporarily" type them as `any`, do not patch around a mismatch in the mapper.

**No exceptions:**
- Not "the backend dev said they'll add it".
- Not "I'll make it optional so it doesn't break".
- Not "just for the mock".

## The Process

Create a todo for each step. Do them in order.

### 1. Read and detect
- [ ] Read the work order, its PRD section, the contract (`docs/superskill/contracts/<slug>.openapi.yaml`) and the copy deck (`docs/superskill/marketing/copy-deck-<slug>.md`) if one exists.
- [ ] Run `node ../superskill/scripts/detect-stack.mjs` (or `node ../ui-taste/scripts/detect-stack.mjs` for the UI layer) and follow the project's existing framework, router, data, form and test conventions. Do not introduce a second data library or test runner.

### 2. Map the screen (write it down before coding)
- [ ] Routes and their URL params/search params.
- [ ] Operations each route calls (by `operationId` from the contract).
- [ ] State owner for every piece of data (table in section "State ownership").
- [ ] Every UI state per view: loading, empty (first-use / no-results / cleared), error, partial, success, offline.
- [ ] The ARIA Authoring Practices pattern for each interactive widget (dialog, combobox, tabs, menu, listbox...).

A screen map for a "Projects" list looks like:

```
/projects?status=active&sort=-updated&cursor=abc
  GET listProjects (cursor pagination)  -> server cache, key ["projects", {status, sort, cursor}]
  status, sort, cursor                  -> URL
  "New project" dialog open             -> UI state (component)
  new-project form input + errors       -> form state (React Hook Form + schema from contract)
  POST createProject                    -> mutation; invalidate ["projects"]; Idempotency-Key
States: loading (skeleton rows x8), empty-first-use, empty-no-results (show filters + "Clear filters"),
        error (inline, retry, keep filters), partial (counts widget failed -> rest renders), offline banner
Widgets: dialog (APG Dialog), status filter (APG Listbox via Radix Select), row actions (APG Menu Button)
```

### 3. Generate the client and start the mock
- [ ] Generate (never hand-write) the typed client from the contract; commit the generator config; CI regenerates and fails on drift.
- [ ] Start a contract-driven mock (Prism for the whole app, MSW for tests). The backend need not exist.
- [ ] Mock handlers include error, empty, slow and paginated scenarios.

Details and code: `references/state-and-data.md`.

### 4. Write tests first
- [ ] **REQUIRED:** use the `test-driven-development` skill.
- [ ] Component tests for each UI state and interaction (query by role and label).
- [ ] One e2e per acceptance criterion that touches the UI, with an axe check.

Details and code: `references/testing-frontend.md`.

### 5. Build: states pass, then a11y pass, then perf pass
- [ ] States: every state from step 2 renders and is reachable from a test.
- [ ] Accessibility: keyboard-only pass, focus management, live regions, WCAG 2.2 new criteria. See `references/accessibility-wcag22.md`.
- [ ] Performance: LCP element prioritized, space reserved for async content, route-level code splitting, no request waterfalls.
- [ ] Visuals and motion via `ui-taste` (its review checklist must pass).

### 6. Verify and report
- [ ] **REQUIRED:** use the `verification-before-completion` skill.
- [ ] Typecheck, lint, unit/component, e2e against the mock (and the real backend when available), axe, Lighthouse on key routes.
- [ ] Paste evidence (command output, CWV numbers, axe result) into the report from `../superskill/templates/report.md` with status DONE / DONE_WITH_CONCERNS / BLOCKED / NEEDS_CONTEXT.

## State Ownership

Pick the owner before writing code:

| Kind | Examples | Owner | Tooling |
|---|---|---|---|
| Server state | Lists, records, current user | The backend; the client holds a cache | TanStack Query, SWR, RTK Query, framework loaders |
| URL state | Filters, sort, page cursor, selected tab, search | The URL (shareable, survives refresh) | Router search params, nuqs |
| Form state | In-progress input, field errors | The form | React Hook Form, TanStack Form, framework forms |
| UI state | Open/closed, hover, local toggles | The component | `useState`, signals |
| Global client state | Theme, unsent drafts, cross-page wizard | A small store, only if truly global | Context, Zustand, Pinia |

Rules:
- Never copy server state into a global store. After a mutation, invalidate or update the cache.
- If a user would share or bookmark it, it is URL state.
- Optimistic updates only with a rollback path; the server response is final truth.
- Derived values are computed, not stored (`const visible = items.filter(...)`, not a second `useState`).

<Bad>
```tsx
// Two sources of truth: the store and the server. Goes stale after any mutation elsewhere.
const { data } = useQuery({ queryKey: ["projects"], queryFn: fetchProjects });
useEffect(() => { if (data) useStore.getState().setProjects(data); }, [data]);
const projects = useStore((s) => s.projects);
```
</Bad>

<Good>
```tsx
// One owner: the query cache. Filters live in the URL, so refresh and share work.
const [status] = useQueryState("status", parseAsStringEnum(["active", "archived"]).withDefault("active"));
const { data, isPending, isError, refetch } = useQuery({
  queryKey: ["projects", { status }],
  queryFn: () => api.GET("/projects", { params: { query: { status } } }).then(unwrap),
});
```
</Good>

## Architecture Rules

**Routing.** Use the framework's conventions (Next.js App Router, React Router/Remix, SvelteKit, Nuxt, Astro). One route = one URL-addressable state. Every route defines loading UI, an error boundary and not-found handling. Deep links work after refresh.

**Server/client boundaries** (frameworks with server components or SSR):
- Default to server rendering for reads and static content. Mark client components only where you need state, effects, handlers or browser APIs; push `"use client"` to the leaves.
- Never import server-only modules (DB clients, secrets) into client code; use `server-only` or the framework guard. Anything passed from server to client is serialized and public.
- Authorization is re-checked on the server; client checks are UX only.

**Errors from the contract.** Map RFC 9457 problem details (`application/problem+json`: `type`, `title`, `status`, `detail`, `instance`, plus extensions such as field `errors`) to UI: field errors next to fields, the rest to an inline or page message. Never render raw server messages or stack traces you did not design for.

**Mutations.** Disable submit while pending. Send `Idempotency-Key` when the contract defines it (payments, orders, anything retried). Invalidate affected queries on success.

## UI States (acceptance criteria, not polish)

| State | Rule |
|---|---|
| Loading | Skeleton matching final layout; no spinner for sub-300 ms operations; keep stale data visible while refetching |
| Empty: first use | Explain what goes here and offer the primary action |
| Empty: no results | Show the query/filters, offer "Clear filters" |
| Error | Human message, retry action, input preserved; route boundary plus inline per widget |
| Partial | One failed widget never blanks the page |
| Offline | Banner, queued or disabled writes, cached reads where safe |

HTTP status to UI: 401 -> re-auth flow; 403 -> explain who can grant access; 404 -> not-found page; 409/412 -> refresh and retry; 422/400 -> field errors; 429 -> respect `Retry-After`; 5xx/network -> retry with backoff and offline notice. Report client errors to the error tracker with the request/trace ID from the response.

## Performance Budgets

Core Web Vitals "good" thresholds (web.dev), measured at the 75th percentile of page loads, mobile and desktop separately:

| Metric | Good | Poor |
|---|---|---|
| LCP (loading) | <= 2.5 s | > 4.0 s |
| INP (responsiveness; replaced FID in March 2024) | <= 200 ms | > 500 ms |
| CLS (visual stability) | <= 0.1 | > 0.25 |

Set per key route in the work order: the three CWV plus a JS budget (initial route JS, gzipped) and image weight. Check with Lighthouse in CI (lab) and `web-vitals` / RUM after launch (field). Lab on a fast laptop is not p75 on a mid-range phone - throttle.

Levers, in the order they usually pay off:
1. Server-render or stream; avoid client-side request waterfalls (parallel fetches, loader-level prefetch).
2. LCP image: `fetchpriority="high"`, never lazy, correct `sizes`, modern format, explicit width/height.
3. Reserve space for anything async (fixes CLS): skeletons with fixed height, `aspect-ratio` on media.
4. Code-split by route; defer third-party scripts; remove unused dependencies.
5. INP: keep handlers light, break long tasks (`scheduler.yield()` where supported, or `setTimeout` chunks), move work off the main thread, `startTransition` for non-urgent renders.
6. Virtualize long lists (> ~200 rows).

Deeper profiling workflow: the `performance-optimization` skill.

## Internationalization

Decide at design time whether i18n is in scope; retrofitting is expensive. If in scope or likely:
- No hard-coded user-facing strings. Copy deck keys map 1:1 to message IDs. ICU MessageFormat for plurals/select (i18next, FormatJS, next-intl, Lingui, Paraglide).
- Format with `Intl.*` and the user's locale; store and transmit UTC ISO 8601 and minor currency units; format only at the edge.
- `lang` on `<html>`, `dir` for RTL, CSS logical properties (`margin-inline-start`), allow ~30-40% text expansion, no text in images.
- Public indexable pages: locale in the URL plus `hreflang` (see `seo`).

```ts
// Right: locale-aware, plural-safe
new Intl.NumberFormat(locale, { style: "currency", currency: "EUR" }).format(amountMinor / 100);
t("projects.count", { count }); // "{count, plural, one {# project} other {# projects}}"
// Wrong: `${count} project${count === 1 ? "" : "s"}` and `$${amount.toFixed(2)}`
```

## Common Rationalizations

| Excuse | Reality |
|---|---|
| "I'll add this field, the backend will surely return it" | That is inventing the contract. NEEDS_CONTEXT or propose a contract change. |
| "I'll wait for the API before starting" | The contract is frozen. Mock it and build now. |
| "Put the fetched data in the global store, it's simpler" | Two sources of truth and stale-data bugs. Use the server-state cache. |
| "Client validation is enough" | The client is a suggestion. The server decides; render its 400/422 field errors. |
| "Empty and error states later" | They are acceptance criteria. Later is never. |
| "Lighthouse is 95 on my laptop" | Lab on a fast machine is not p75 on a mid-range phone. Throttle and check field data. |
| "axe passes, so it's accessible" | Automation catches a fraction. Do the keyboard and screen-reader pass. |
| "`waitForTimeout(2000)` fixes the flake" | It hides a race. Use web-first assertions. |
| "Just this one inline string" | Every inline string is an i18n bug and copy-deck drift. |
| "Hand-typing the response type is faster" | Until the contract changes and the compiler cannot tell you. Generate. |

## Red Flags - STOP

- A type for an API response written by hand.
- `useEffect` that copies query data into `useState` or a store.
- Filters, tabs or pagination that reset on refresh.
- A view with only a happy path; no test renders its error state.
- `any`, `as unknown as`, or `// @ts-ignore` around API data.
- `waitForTimeout`, `sleep`, or retry-until-green in tests.
- A `div` with `onClick`.
- Lazy-loaded hero image.
- A performance claim without a number and the conditions it was measured under.

**Any of these: stop, fix the cause, then continue.**

## Quick Reference

| Need | Do |
|---|---|
| Typed API client | `openapi-typescript` + `openapi-fetch`, Orval, or Hey API; regenerate in CI |
| Mock while backend builds | Prism (whole app), MSW (tests, Storybook) |
| Server data | TanStack Query / SWR / framework loaders; invalidate on mutation |
| Shareable UI state | URL search params (nuqs or router helpers) |
| Forms | React Hook Form / TanStack Form + schema generated from contract |
| Errors | RFC 9457 problem details -> field errors + inline message |
| E2E + a11y | Playwright + `@axe-core/playwright` |
| Component tests | Vitest/Jest + Testing Library + MSW, query by role |
| CWV good | LCP <= 2.5 s, INP <= 200 ms, CLS <= 0.1 at p75 |
| Target | WCAG 2.2 AA |

## Definition of Done Checklist

- [ ] Client generated from the current contract; no hand-typed API shapes; no fields outside the contract
- [ ] State owners chosen; no server data duplicated in a global store
- [ ] Forms validate client-side from the shared schema and render server field errors
- [ ] Loading, empty, error, partial (and offline if relevant) states implemented and tested
- [ ] Keyboard-only pass, axe clean, WCAG 2.2 new AA criteria checked
- [ ] CWV budgets met on key routes (numbers pasted); LCP image prioritized; no CLS from async content
- [ ] Unit + component + e2e per acceptance criterion pass; visual baselines reviewed
- [ ] Strings externalized (if i18n in scope); dates/numbers via `Intl`
- [ ] `ui-taste` review checklist passed

## Integration

- **Before:** `writing-plans` (work order exists), `api-design` (contract frozen), `copywriting` (copy deck keys), `ui-taste` direction (tokens, brief).
- **During:** `test-driven-development`, `ui-taste`, `systematic-debugging` for any failure you do not immediately understand.
- **After:** `browser-qa` for the user-flow pass, `verification-before-completion`, `code-review`.
- **Phones:** `mobile-and-pwa` adds install, offline, push, safe areas and store release on top of this skill.
- **Shared assets:** `../superskill/templates/work-order.md`, `../superskill/templates/report.md`, `../superskill/templates/test-plan.md`, `../superskill/prompts/frontend-implementer.md`, `../superskill/scripts/detect-stack.mjs`.

## References

- `references/state-and-data.md` - typed client, query/mutation patterns, URL state, forms with shared schema, problem-details mapping, MSW and Prism mocks, optimistic updates.
- `references/accessibility-wcag22.md` - baseline, the WCAG 2.2 additions, widget patterns with code, keyboard and screen-reader test scripts.
- `references/testing-frontend.md` - test layers, component tests with MSW, Playwright e2e with axe, visual tests, flake rules.
