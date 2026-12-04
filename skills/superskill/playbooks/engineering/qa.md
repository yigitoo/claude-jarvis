# QA in a real browser

**Purpose:** prove the product works the way a user will use it - in a real browser, on real routes, with real data shapes - and fix what doesn't, at the root.
**Owner:** QA/Review role; any frontend implementer for their own work order before reporting DONE.
**Adapted from:** gstack `/qa` and `/qa-only` (test -> fix -> verify loop, regression test before repair) - MIT, see `NOTICE.md`.

## When to use

- Before Gate C on any M/L release, for every changed user journey
- After a frontend work order, before reporting DONE
- When the user says "test it in the browser", "QA this", "does it actually work"
- To reproduce a UI bug before debugging it ([debugging.md](debugging.md))

**Report-only mode:** if the user asked only for a QA report (or you are reviewing someone else's work), find and document; do not fix.

## The Iron Law

```
NO UI CLAIM WITHOUT A BROWSER RUN AND ITS EVIDENCE
```

Component tests passing does not mean the page works. Screenshots, console output and network results are the evidence.

## Tools

| Tool | Use when |
|---|---|
| **Claude in Chrome** (browser extension) | Interactive exploration in the user's real browser, including signed-in flows; quick reproduction |
| **Playwright** (`npx playwright test`, or a short script) | Repeatable checks, regression tests, screenshots at fixed viewports, CI |
| `@axe-core/playwright` or the axe browser extension | Automated accessibility scan |
| Lighthouse / PageSpeed Insights / `web-vitals` library | Core Web Vitals and performance budget |

Never type real user credentials into a test. Use seeded test accounts or a dev auth bypass the backend provides for non-production environments.

## Process

1. **Scope.** List the journeys from the PRD/work orders that changed (e.g. sign up, create project, invite teammate, checkout). Note the base URL and the test accounts. Start from a clean git tree so fixes are isolated.
2. **Baseline run.** For each journey, at desktop (1440x900) and mobile (390x844):
   - Walk the happy path; then edge paths: empty state, validation errors, slow network (throttle), server error (mock 500), unauthorized, very long text, back/refresh mid-flow
   - Capture: screenshot per step, browser console errors, failed network requests, unexpected redirects
3. **Triage.** Each issue gets an ID (`QA-001`), severity (critical / high / medium / low), repro steps, expected vs actual, evidence path. Fix tier by default: critical + high + medium; low goes to follow-ups.
4. **Fix loop** (skip in report-only mode), per issue:
   1. Reproduce minimally; form a root-cause hypothesis ([debugging.md](debugging.md))
   2. **Regression test before the repair** - Playwright or component test that fails because of the bug
   3. Minimal fix in the responsible file(s) only
   4. Re-run the regression test, the affected journey, and the suite
   5. Commit fix + test together: `fix(qa): QA-003 checkout button stays disabled after coupon error`
   6. Classify: **verified** / **best-effort** (partially verified, say why) / **reverted** (fix made it worse - undo only this fix, keep the test, mark deferred)
5. **Stop and evaluate** every 5 fixes and after any revert. Two reverts, or fixes sprawling into unrelated files -> stop and hand the list to the PM.
6. **Final pass.** Re-run every journey in scope, accessibility scan, CWV check. Compare with baseline; any new regression is a finding.
7. **Report** to `.superskill/reports/qa-<date>.md` with screenshots under `.superskill/reports/qa-<date>/`.

## Accessibility checks (WCAG 2.2 AA)

Automated scans catch roughly a third of issues; always add the manual pass.

- [ ] Axe scan: 0 serious/critical violations on changed pages
- [ ] Keyboard only: every action reachable, logical tab order, visible focus, no traps; Esc closes dialogs; focus returns to trigger
- [ ] **Focus not obscured** by sticky headers/cookie bars (2.4.11)
- [ ] **Target size** at least 24x24 CSS px or adequate spacing (2.5.8)
- [ ] **Dragging movements** have a single-pointer alternative (2.5.7)
- [ ] **Redundant entry** avoided in multi-step forms (3.3.7); **accessible authentication** - no cognitive test without alternative, paste allowed in password fields (3.3.8)
- [ ] Labels and names on inputs/icon buttons; errors announced and tied to fields
- [ ] Contrast: text 4.5:1 (3:1 large), UI components 3:1
- [ ] Zoom to 200% and 320 px width reflow without horizontal scroll
- [ ] `prefers-reduced-motion` respected (ui-taste motion rules)

## Performance checks (Core Web Vitals)

"Good" thresholds, measured at the 75th percentile of page loads:

| Metric | Good | Measures |
|---|---|---|
| LCP | <= 2.5 s | Loading of the main content |
| INP | <= 200 ms | Responsiveness to interactions |
| CLS | <= 0.1 | Visual stability |

Lab tools (Lighthouse) approximate; field data (CrUX, RUM via `web-vitals`) is the truth after launch. Also check: JS shipped per route vs budget in [../frontend/frontend.md](../frontend/frontend.md), image sizes, no long tasks on primary interactions.

## Report format

```text
QA report - 2026-12-04 - staging.example.com (commit abc123)
Journeys: 5 tested (desktop + mobile)  |  Issues: 7 (1 critical, 2 high, 3 medium, 1 low)
Fixed & verified: 5  |  Best-effort: 1  |  Deferred: 1
A11y: axe 0 serious; keyboard pass OK; 1 contrast issue fixed (QA-006)
CWV (lab, mobile): LCP 2.1 s, INP 140 ms, CLS 0.02 - within budget
QA-001 [critical] Checkout 500 on coupon with spaces - fixed (trim + test e2e/checkout.spec.ts:41) - verified
...
Evidence: .superskill/reports/qa-2026-12-04/
```

## Red flags

| Thought | Reality |
|---|---|
| "Unit tests pass, the page must work" | Routing, hydration, CSS and real data break pages. Open the browser. |
| "Looks fine on my desktop viewport" | Test mobile and the error states. |
| "I'll fix it and add the test later" | Regression test first, or the fix is unproven. |
| "While I'm here I'll fix this other thing" | Separate issue, separate commit, or a follow-up. |
| "Axe is clean, so it's accessible" | Do the keyboard and zoom pass. |
| "Console errors are just noise" | They are findings until explained. |

## Outputs

- QA report + screenshots in `.superskill/reports/`
- Regression tests committed with each fix
- Deferred issues as follow-ups for the PM ([../pm/planning.md](../pm/planning.md))
- QA line in the PR check record

## Links

[verification.md](verification.md) | [debugging.md](debugging.md) | [tdd.md](tdd.md) | [../frontend/frontend.md](../frontend/frontend.md) | [../frontend/ui-taste/GUIDE.md](../frontend/ui-taste/GUIDE.md)
