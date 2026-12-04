# Frontend engineering

## Purpose / When to use

The engineering half of the Frontend role: app architecture, data flow from the frozen contract, state, forms, performance, accessibility, testing, i18n and UI states. Use it for any frontend work order, any new screen or app, and when reviewing frontend code.

Visual design, motion, component-library choice and taste are **not** here - they live in `playbooks/frontend/ui-taste/GUIDE.md` (run its stack detector first, follow its layer model and motion budget). This file decides how the UI *works*; GUIDE.md decides how it *looks and moves*. Do both for every screen.

```
IRON LAW: THE FRONTEND BUILDS AGAINST THE FROZEN CONTRACT, NEVER AGAINST GUESSES.
Every request, response, error and enum comes from docs/superskill/contracts/.
Missing or wrong in the contract? Report NEEDS_CONTEXT to the PM - do not invent fields.
```

## Process (per work order)

1. **Read** the work order, its PRD section, the contract (`docs/superskill/contracts/<slug>.openapi.yaml`) and any copy deck (`docs/superskill/marketing/`). Run `node <skill-dir>/scripts/detect-stack.mjs` and follow the project's existing framework, router, data and test conventions.
2. **Map the screen**: routes, data each route needs (which operations), state per piece of data (table below), every UI state (loading, empty, error, partial, success, offline), and the a11y pattern of each interactive widget.
3. **Generate the typed client** from the contract (or regenerate it) and start the mock (sections 2-3). The backend need not exist yet.
4. **Write tests first** for behavior (`playbooks/engineering/tdd.md`): component tests for states and interactions, one e2e per acceptance criterion that touches the UI.
5. **Build** with the system components chosen via GUIDE.md. States pass, then a11y pass, then perf pass.
6. **Verify** (`playbooks/engineering/verification.md`): typecheck, lint, unit/component, e2e against the mock (and the real backend when available), axe scan, Lighthouse/CWV numbers on key routes. Paste evidence in the report.

## 1. Architecture

**Routing.** Use the framework's file/route conventions (Next.js App Router, React Router/Remix, SvelteKit, Nuxt, Astro). One route = one URL-addressable state. Every route defines its loading UI, error boundary and not-found handling. Deep links must work after a refresh.

**Server/client boundaries** (frameworks with server components or SSR):
- Default to server rendering for data reads and static content; mark client components only where you need state, effects, event handlers or browser APIs. Push `"use client"` down to the leaves.
- Never import server-only modules (DB clients, secrets) into client code; use the framework's `server-only` guard or equivalent. Anything passed from server to client is serialized and public.
- Mutations go through the contract API (or framework server actions that call it). Authorization is always re-checked on the server; client checks are UX only.

**State - pick the owner before writing code:**

| Kind | Examples | Owner | Tooling |
|---|---|---|---|
| Server state | Lists, records, current user | The backend; the client holds a cache | TanStack Query, SWR, RTK Query, framework loaders |
| URL state | Filters, sort, page cursor, selected tab, search | The URL (shareable, survives refresh) | Router search params (nuqs or framework helpers) |
| Form state | In-progress input, field errors | The form | React Hook Form, TanStack Form, framework forms |
| UI state | Open/closed, hover, local toggles | The component | `useState`, signals |
| Global client state | Theme, unsent drafts, cross-page wizard | A small store, only if truly global | Context, Zustand, Pinia |

Rules: never copy server state into a global store; invalidate or update the cache after mutations instead. If a user would want to share or bookmark it, it belongs in the URL. Optimistic updates only with a rollback path and the server as the final truth.

## 2. Data from the contract

- **Generate, don't hand-write, the client.** From OpenAPI: `openapi-typescript` + `openapi-fetch`, Orval, or Hey API (TS); `openapi-generator` for other languages. Commit the generator config; regenerate in CI and fail on drift.
- Wrap the generated client once (base URL, auth, tracing headers, error mapping); features call typed operations, not `fetch` strings.
- Map RFC 9457 problem details (`application/problem+json`: `type`, `title`, `status`, `detail`, `instance`, plus extensions such as field `errors`) to UI: field errors next to fields, the rest to a page/toast message. Never show raw stack traces or server messages you did not design for.
- Pagination follows the contract (usually cursor: keep the cursor in the URL or query key; use infinite queries for feeds).
- Send `Idempotency-Key` on retried or double-submit-prone mutations when the contract defines it (payments, orders). Disable the submit button while pending regardless.

```ts
// api/client.ts - typed client generated from the frozen contract
import createClient from "openapi-fetch";
import type { paths } from "./schema"; // npx openapi-typescript contracts/app.openapi.yaml -o api/schema.d.ts
export const api = createClient<paths>({ baseUrl: import.meta.env.VITE_API_URL });
// const { data, error } = await api.GET("/projects/{id}", { params: { path: { id } } });
```

**Forms and validation shared with the backend.** One schema, two enforcers. Derive client validation from the same source as the server: generate Zod/Valibot schemas from OpenAPI (Orval, Hey API plugins, or similar) or share a schema package in a TS monorepo. The client validates for fast feedback; the server validates for truth - always handle server-side 400/422 field errors too. Forms: labels bound to inputs, errors linked with `aria-describedby`, focus moves to the first error on submit, input preserved on failure, pending state visible.

## 3. Mocking while the backend builds

Frontend starts as soon as the contract is frozen (Gate B), in parallel with backend.
- **Contract-driven mock server**: Prism (`prism mock contract.yaml`) serves examples and validates requests against the spec. Good for running the whole app.
- **In-app mocks**: MSW handlers typed from the generated types (or generated by Orval/msw-auto-mock) for component tests, Storybook and e2e. Include error, empty, slow and paginated scenarios, not only the happy path.
- Mocks never contain fields absent from the contract. When the real backend lands, run the e2e suite against it; contract mismatches are bugs on whichever side diverged from the spec - report them, don't patch around them.

## 4. Performance budgets

Core Web Vitals "good" thresholds (web.dev, measured at the 75th percentile of page loads, mobile and desktop separately):

| Metric | Good | Poor |
|---|---|---|
| LCP (loading) | <= 2.5 s | > 4 s |
| INP (responsiveness) | <= 200 ms | > 500 ms |
| CLS (visual stability) | <= 0.1 | > 0.25 |

Budgets per key route, set in the work order or PRD: the three CWV above plus a JS budget (e.g. initial route JS gzipped) and image weight. Check with Lighthouse/PageSpeed in CI (lab) and real-user data (`web-vitals` library or RUM) after launch.

Levers: render on the server/stream where possible; preload/prioritize the LCP image (`fetchpriority="high"`, never lazy-load it); responsive images in modern formats with explicit width/height; reserve space for anything async (fixes CLS); code-split by route; defer third-party scripts; break long tasks and keep event handlers light (fixes INP); virtualize long lists; avoid request waterfalls (parallel fetches, loader-level prefetch).

## 5. Accessibility - WCAG 2.2 AA

Target WCAG 2.2 Level AA (the current W3C Recommendation; WCAG 3 is still a draft). Baseline every screen:
- Semantic HTML first (`button`, `a`, `nav`, `main`, headings in order, `label`); ARIA only to fill gaps, following the ARIA Authoring Practices pattern for the widget.
- Everything works with keyboard only; visible focus; logical focus order; dialogs trap and restore focus; Escape closes.
- Text contrast 4.5:1 (3:1 for large text and UI component boundaries); no information by color alone.
- Images have alt text (empty for decorative); icon-only buttons have accessible names.
- Status changes announced (`aria-live`/`role="status"`) for async results, toasts and form errors.
- Respects `prefers-reduced-motion` (GUIDE.md section 4) and 200% zoom / 320 px reflow.

The criteria **new in WCAG 2.2** that developers most often miss (w3.org "What's New in WCAG 2.2"):

| SC | Level | What to do |
|---|---|---|
| 2.4.11 Focus Not Obscured (Minimum) | AA | Sticky headers, cookie bars and chat widgets must not fully hide the focused element (`scroll-padding`, layout). |
| 2.5.7 Dragging Movements | AA | Every drag action (sortable lists, sliders, maps) has a single-pointer alternative (buttons, click-to-move). |
| 2.5.8 Target Size (Minimum) | AA | Pointer targets at least 24x24 CSS px, or enough spacing; exceptions for inline links and equivalents. |
| 3.2.6 Consistent Help | A | Help/contact mechanisms appear in the same relative order across pages. |
| 3.3.7 Redundant Entry | A | Don't make users re-enter info already given in the same process (auto-fill or offer to select it). |
| 3.3.8 Accessible Authentication (Minimum) | AA | No cognitive tests to log in: allow paste and password managers, offer passkeys/email links; CAPTCHAs need an alternative. |

(Also new: 2.4.12, 2.4.13, 3.3.9 at AAA. 4.1.1 Parsing was removed.) Automated tools catch only part of WCAG - also do a keyboard pass and a screen-reader smoke test (VoiceOver or NVDA) on new flows.

## 6. Testing

| Layer | Tool (pick the project's) | Covers |
|---|---|---|
| Unit | Vitest / Jest | Pure logic: formatters, reducers, mappers, schema rules |
| Component | Testing Library (+ MSW) or Playwright component tests | Each UI state, interactions, a11y roles; query by role/label, not test IDs |
| E2E | Playwright | One test per UI acceptance criterion; critical journeys; runs against mock in CI and real backend before release |
| A11y | `@axe-core/playwright` in e2e; eslint a11y plugin | Zero serious/critical violations on new screens |
| Visual | Playwright `toHaveScreenshot()` or Storybook + Chromatic/Lost Pixel | Key screens in light/dark and mobile/desktop; review diffs, never blind-update baselines |

```ts
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("create project shows it in the list", async ({ page }) => {
  await page.goto("/projects");
  await page.getByRole("button", { name: "New project" }).click();
  await page.getByLabel("Name").fill("Apollo");
  await page.getByRole("button", { name: "Create" }).click();
  await expect(page.getByRole("link", { name: "Apollo" })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
```

Flaky test = bug: use web-first assertions and auto-waiting, never fixed sleeps. Deeper QA flow: `playbooks/engineering/qa.md`.

## 7. Internationalization

Decide at Design whether i18n is in scope; retrofitting is expensive. If yes (or likely):
- No hard-coded user-facing strings; keys in message catalogs (copy deck keys from Marketing map 1:1). ICU MessageFormat for plurals, gender and select (i18next, FormatJS/react-intl, next-intl, Lingui, Paraglide).
- Format dates, numbers, currencies, lists and relative times with `Intl.*` and the user's locale; store and transmit UTC/ISO 8601 and minor currency units, format only at the edge.
- Set `lang` on `<html>` and `dir` for RTL; use CSS logical properties (`margin-inline-start`); allow ~30-40% text expansion; no text in images.
- Locale in the URL (`/de/...`) for public, indexable pages, plus `hreflang` (`playbooks/marketing/seo.md`).

## 8. Error, loading and empty states

Every data-driven view ships all of these - they are acceptance criteria, not polish:
- **Loading**: skeletons that match the final layout; no spinner for sub-300 ms operations; keep stale data visible while refetching.
- **Empty**: first-use (explain + primary action), no-results (show the query, offer to clear filters), cleared (success).
- **Error**: route-level error boundary plus inline errors per widget; human message, retry action, preserved input; 401 -> re-auth flow, 403 -> explain, 404 -> not-found page, 409/412 -> refresh-and-retry, 429 -> respect `Retry-After`, 5xx/network -> retry with backoff and an offline notice.
- **Partial/degraded**: one failed widget must not blank the page.
- Report client errors to the error tracker with the trace/request ID from the response.

## Checklist (before reporting DONE)

- [ ] Client generated from the current contract; no hand-typed API shapes; no fields outside the contract
- [ ] State owners chosen (server cache / URL / form / UI); no server data duplicated in a global store
- [ ] Forms validate client-side from the shared schema and render server field errors
- [ ] Loading, empty, error, partial states implemented and tested
- [ ] Keyboard-only pass, axe clean, WCAG 2.2 new AA criteria checked (focus not obscured, target size, dragging alternative, accessible auth)
- [ ] CWV budgets met on key routes (numbers pasted); LCP image prioritized; no layout shift from async content
- [ ] Unit + component + e2e for each acceptance criterion pass; visual baselines reviewed
- [ ] Strings externalized (if i18n in scope); dates/numbers via `Intl`
- [ ] GUIDE.md review checklist passed for visuals and motion

## Red flags

| Thought | Reality |
|---|---|
| "I'll add this field, the backend will surely return it" | Inventing contract. NEEDS_CONTEXT to the PM, or propose a contract change. |
| "I'll wait for the API before starting" | The contract is frozen - mock it and build now. |
| "Put the fetched data in the global store" | Now you have two sources of truth and stale bugs. Use a server-state cache. |
| "Validation on the client is enough" | The client is a suggestion. The server decides; render its errors. |
| "Empty and error states later" | Later is never. They are acceptance criteria. |
| "Lighthouse is 95 on my laptop" | Lab on a fast machine is not p75 on a mid-range phone. Check the CWV numbers properly. |
| "axe passes, so it's accessible" | Automation catches a fraction. Do the keyboard and screen-reader pass. |
| "`waitForTimeout(2000)` fixes the flake" | It hides a race. Use web-first assertions. |
| "Just this one string inline" | Every inline string is an i18n bug and a copy-deck drift. |

## Outputs

- Code + tests in the project; regenerated client; mock handlers covering non-happy paths
- Report (`templates/report.md`) with status, CWV/a11y/test evidence, contract issues found, follow-ups

## Related

- `playbooks/frontend/ui-taste/GUIDE.md` - visual, motion, component library choice, review checklist
- `playbooks/backend/api-design.md` - the contract you consume; `templates/api-contract.openapi.yaml`
- `playbooks/engineering/tdd.md`, `playbooks/engineering/qa.md`, `playbooks/engineering/verification.md`
- `playbooks/marketing/copywriting.md` (copy deck), `playbooks/marketing/seo.md` (metadata, hreflang)
- `prompts/frontend-implementer.md`, `templates/work-order.md`, `templates/report.md`
