# Frontend

**Purpose:** build the client side - routes, screens, state, data fetching, forms, accessibility, performance, tests - as a disciplined engineer, against the frozen contract. Visual design and motion decisions are delegated to the embedded **ui-taste** module: [ui-taste/GUIDE.md](ui-taste/GUIDE.md).

**When to use:** any work order with `role: frontend`; UI, page, component, form, routing, client state or frontend performance requests. For "make it look/feel better", restyles, animation and UI reviews, go straight to [ui-taste/GUIDE.md](ui-taste/GUIDE.md) and come back here for structure, data and tests.

## The Iron Law

```
BUILD AGAINST THE CONTRACT, NOT AGAINST GUESSES. EVERY SCREEN WORKS BY KEYBOARD, ON A PHONE, WITH MOTION OFF.
```

## Division of labor

| This file owns | ui-taste owns |
|---|---|
| Routing, rendering mode, server/client boundaries | Library choice per UI need (13 libraries, layer model) |
| Data fetching from the contract, typed clients, caching | Visual hierarchy, spacing, type, color, tokens |
| Client state model, forms + validation | Motion budget, easing, reduced motion details |
| Performance budgets (Core Web Vitals), bundle size | Section recipes (hero, pricing, dashboard, cmdK...) |
| Accessibility baseline (WCAG 2.2 AA) and a11y tests | "AI slop" detector and visual review checklist |
| Testing strategy, i18n, error/loss handling | Licensing of UI components |

## Process for a frontend work order

1. **Read the project.** `node <skill-dir>/scripts/detect-stack.mjs` (framework, router, package manager) and, for UI libraries, `node <skill-dir>/playbooks/frontend/ui-taste/scripts/detect-stack.mjs`. Read existing components, tokens, routes, data layer. The project's conventions win.
2. **Read the order**: work order, PRD stories, UX flow, copy deck ([copywriting.md](../marketing/copywriting.md)), and the contract (`docs/superskill/contracts/*.openapi.yaml`). Missing state (empty/error/loading) or copy? Ask the PM (`NEEDS_CONTEXT`), don't invent.
3. **Start from the mock.** If backend isn't done, run the contract mock (`npx @stoplight/prism-cli mock <contract>`) and generate the typed client. Never hand-write response types that the contract defines.
4. **Plan the screen**: route, data needed (which operations), state (server vs URL vs local), components per layer and motion budget (ui-taste section 6 "Plan").
5. **Test first** for behavior ([tdd.md](../engineering/tdd.md)): component tests for interactions and states; e2e for the story's acceptance criteria.
6. **Build**: structure -> data -> states (empty, loading, error, success, disabled) -> polish via ui-taste.
7. **Verify** ([verification.md](../engineering/verification.md)): typecheck, lint, tests, build, then a browser pass ([qa.md](../engineering/qa.md)): 375 px + desktop, light/dark, keyboard-only, reduced motion, slow network. Paste evidence.
8. **Report** to the PM with status, files, evidence, screenshots if available.

## Architecture

**Rendering.** Pick per route, not per app:

| Route type | Default |
|---|---|
| Marketing, docs, blog | Static / pre-rendered (SSG/ISR), minimal JS |
| Authenticated app screens | Server-rendered shell + client interactivity where needed (React Server Components in Next.js App Router; loaders in React Router/Remix; SPA is fine behind login) |
| Highly interactive tools (editors, canvases) | Client-rendered islands inside a server shell |

**Server/client boundaries** (RSC frameworks): fetch data in server components; put `"use client"` on the smallest interactive leaves, not on pages or layouts; pass serializable props only; secrets and privileged calls stay server-side (server actions/route handlers re-check auth - they are public endpoints).

**Folder layout**: by feature, not by file type - `features/billing/{components,api,hooks,schemas,tests}`; shared UI in `components/ui` (shadcn convention); no cross-feature imports of internals.

## State

Classify every piece of state before choosing a tool:

| Kind | Examples | Tool |
|---|---|---|
| **Server state** | Lists, records, user profile | Framework loaders/RSC, or a query cache (TanStack Query, SWR); never copy into a global store |
| **URL state** | Filters, tabs, pagination cursor, selected id | Search params / route params - shareable, back-button safe |
| **Form state** | Inputs, dirty, errors | Form library (React Hook Form, TanStack Form, framework actions) |
| **Local UI state** | Open/closed, hover, step | `useState`/`useReducer` in the component |
| **Global client state** | Theme, auth session snapshot, cross-route wizard | Context or a small store (Zustand, Jotai) - only when truly global |

Rules: one source of truth per datum; derive, don't sync; invalidate server state after mutations (or update optimistically with rollback on error).

## Data fetching from the contract

- Generate the client from OpenAPI (openapi-typescript + openapi-fetch, orval, Kubb, or the stack's generator). Regenerate on contract change; CI fails if generated code is stale.
- Handle RFC 9457 Problem Details: map `type` to user messages, show field errors from `errors[].pointer`, show a support/trace ID for unexpected errors.
- Cursor pagination: keep `cursor` in the URL or query key; "Load more" or infinite scroll with a visible end state.
- Send `Idempotency-Key` on retryable creates (payments, orders) and disable double-submit.
- Timeouts and retry policy: retry idempotent GETs only; never auto-retry POSTs without an idempotency key.
- Auth: cookie session (preferred for browsers) or bearer token kept out of `localStorage` when avoidable (XSS-readable).

## Forms and validation

- Share validation with the backend: same schema source (e.g. Zod/Valibot schemas generated from or checked against the OpenAPI schema). Client validation is UX; server validation is security.
- Native semantics: `<label for>`, `type`, `autocomplete`, `inputmode`; errors linked with `aria-describedby`; focus the first invalid field on submit; don't disable the submit button as the only error signal.
- Pending state on submit, success feedback, and preserved input on error.
- WCAG 2.2 adds: don't require re-entering info already given in the same process (3.3.7 Redundant Entry) and accessible authentication without cognitive tests such as puzzles (3.3.8).

## Accessibility (WCAG 2.2 AA)

WCAG 2.2 is the current W3C Recommendation (also ISO/IEC 40500:2025); WCAG 3 is still a draft. Target **2.2 AA**.

- [ ] Semantic HTML first; ARIA only to fill gaps. Accessible primitives (Base UI / Radix / React Aria via ui-taste) for dialogs, menus, comboboxes.
- [ ] Keyboard: every action reachable; visible focus; focus not obscured by sticky headers (2.4.11); logical order; Escape closes overlays; focus restored.
- [ ] Contrast: 4.5:1 body text, 3:1 large text and UI components/focus indicators.
- [ ] Target size at least 24x24 CSS px (2.5.8); aim for 44x44 on touch.
- [ ] Dragging has a single-pointer alternative (2.5.7).
- [ ] Images have `alt`; icon buttons have labels; one `h1`, ordered headings; landmarks.
- [ ] Live regions for async results (toasts, form status); motion respects `prefers-reduced-motion` (ui-taste).
- [ ] Automated check (axe via `@axe-core/playwright` or Storybook a11y addon) in CI + a manual keyboard and screen-reader pass for key flows. Automated tools catch only part of the issues.

## Performance budgets (Core Web Vitals)

"Good" thresholds at the 75th percentile of page loads: **LCP <= 2.5 s, INP <= 200 ms, CLS <= 0.1**.

| Lever | Practice |
|---|---|
| LCP | Server-render the LCP element; preload hero image/font; modern formats with explicit sizes; no client-only hero; heavy effects lazy and out of the LCP path (ui-taste) |
| INP | Small client bundles; split long tasks; avoid re-rendering large trees on input; defer non-urgent updates (`startTransition`) |
| CLS | Reserve space for images, ads, embeds, skeletons that match final layout; `font-display` + size-adjusted fallbacks |
| Bundle | Per-route JS budget (e.g. <= ~170 KB compressed for app routes as a starting point; set yours in the PRD); check with the bundler analyzer; dynamic-import heavy libs |

Measure: Lighthouse/PageSpeed for lab, field data (RUM via `web-vitals` library or your analytics) after launch. Budgets go in the PRD's non-functional requirements and CI where possible (Lighthouse CI).

## Testing strategy

| Level | Tool examples | Covers |
|---|---|---|
| Unit | Vitest/Jest | Pure logic, formatters, reducers, schema rules |
| Component | Testing Library (+ Vitest), Storybook interaction tests | States, interactions, a11y roles - query by role/label, not test IDs |
| Contract/mock | MSW or the Prism mock with the generated client | UI against contract responses incl. errors and empty lists |
| E2E | Playwright | Each PRD acceptance criterion's happy path + one key failure path, on preview deploys |
| Visual | Playwright screenshots or Chromatic | Regressions in key screens, light/dark, mobile |

Don't test implementation details; test what the user sees and does.

## i18n and content

- No hard-coded user-facing strings in components when the product is (or will be) multilingual - use message keys that match the copy deck.
- ICU message format for plurals/gender; `Intl` APIs for dates, numbers, currency; locale in the URL for public pages (SEO, [seo.md](../marketing/seo.md)).
- Design for 30-40% text expansion and RTL if in scope (`dir`, logical CSS properties).

## Definition of Done - frontend

- [ ] Matches acceptance criteria; uses the generated client; no hand-typed API shapes.
- [ ] All states designed: empty, loading, error, success, disabled, offline/slow.
- [ ] WCAG 2.2 AA checklist passed; axe clean on changed screens.
- [ ] Core Web Vitals budget respected on preview (lab) for changed routes.
- [ ] ui-taste review checklist passed ([review-checklist](ui-taste/references/review-checklist.md)).
- [ ] Tests: component + e2e for the story; typecheck, lint, build green.
- [ ] Analytics events from the tracking plan fired with correct properties ([growth.md](../marketing/growth.md)).

## Red flags

| Thought | Reality |
|---|---|
| "I'll type the API response myself, it's quicker" | It drifts from the contract silently. Generate it. |
| "Put it all in a global store" | Server state in a store means stale data and sync bugs. Use the query cache/URL. |
| "`use client` on the page, simpler" | You just shipped the whole page as JS. Push it to the leaves. |
| "Accessibility pass at the end" | Retrofitting a11y means rebuilding components. Use accessible primitives now. |
| "Looks fine on my laptop" | Check 375 px, slow 4G, keyboard, reduced motion. |
| "The design didn't show an error state" | Then ask the PM; don't ship a blank screen. |
| "Let me add a cool animation" | Motion budget and reason first - ui-taste. |

## Outputs

- Code, tests, stories; screenshots for the report.
- Contract feedback to backend before Gate B (missing fields, awkward shapes).
- ADRs for rendering mode, state tools, i18n approach.

Related: [ui-taste/GUIDE.md](ui-taste/GUIDE.md), [api-design.md](../backend/api-design.md), [qa.md](../engineering/qa.md), [code-review.md](../engineering/code-review.md), [planning.md](../pm/planning.md), [copywriting.md](../marketing/copywriting.md)
