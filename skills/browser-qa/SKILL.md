---
name: browser-qa
description: Use when a user-facing flow changed and must be checked in a real browser, before release readiness (Gate C) for work with UI, when someone reports "it's broken on the site", when asked to QA, smoke-test, dogfood or audit an app, or when an API/CLI needs the same end-to-end exploratory pass without a UI.
---

# Browser QA

## Overview

Use the product the way a user would - in a real browser, against a running build - find what is broken, and (in fix mode) fix each issue at its root with a regression test. Unit tests prove functions; QA proves the product.

**Core principle:** nothing counts as verified in the UI until a browser showed it, and nothing counts as fixed until a failing test reproduced it first.

## When to use

- Before Gate C (`shipping-releases`) for any M/L work with UI.
- After a frontend work order that changes a user flow (as part of review, or as its own `role: qa` work order).
- A user reports "it's broken" - reproduce here, then `systematic-debugging`.
- APIs and CLIs without a UI: the same loop, with `curl`/an HTTP client or the CLI as "the browser".

**Not for:** pure logic changes fully covered by unit/integration tests; visual design critique (that is `ui-taste`); load testing (`scalability`).

## Modes

| Mode | Does | Use when |
|---|---|---|
| **Fix** (default) | Explore -> triage -> reproduce -> regression test -> root-cause fix -> re-verify | You own the code and the tree is clean |
| **Report-only** | Explore -> triage -> report. Never edits product code or tests | Auditing someone else's branch, pre-release sweep, the PM wants a list first |
| **Regression** | Re-run a previous report's charters and issues; report fixed/new/still-open | After a fix batch or before release |

## The Iron Law

```
NO BUG IS FIXED UNTIL IT IS REPRODUCED, COVERED BY A FAILING TEST, AND RE-VERIFIED IN THE BROWSER.
NO UI CLAIM WITHOUT A BROWSER RUN THAT SHOWED IT.
```

## Tools (use the first available)

1. **Playwright** (`@playwright/test`) - scripted, repeatable, multi-viewport, CI-ready; the default for regression tests and evidence. Recipes that run as-is: `references/playwright-recipes.md`.
2. **A browser the harness provides** - Claude in Chrome (the user's real Chrome; good for flows the user is already signed into - work in a new tab, never touch other tabs, stop before purchases/messages/account changes), a built-in browser pane, or a Playwright MCP server.
3. **No browser at all:** say so, run HTTP-level checks (`curl -sS -o /dev/null -w '%{http_code}'`), and mark every browser check "not done" in the report. Never describe what a page "would show".

Never type real credentials. Use seeded test accounts or a session the user set up. Install once if needed: `npm i -D @playwright/test @axe-core/playwright && npx playwright install chromium`.

## Process

Create a todo per phase, and per charter in phase 2.

### 0. Setup

- [ ] Fix mode: clean tree (`git status --porcelain` empty). Dirty? Ask: commit, stash, or abort.
- [ ] Start the app the documented way (README, `package.json` scripts, `docker compose up`). Record URL, commit SHA (`git rev-parse --short HEAD`), browser and version.
- [ ] Seed data: a normal account, an empty account, a worst-case account (long names, unicode, RTL, many items, zero items).
- [ ] Scope: what changed? `git diff <base>...HEAD --name-only` mapped to routes/pages; plus the acceptance criteria and `docs/superskill/` test plan (`../superskill/templates/test-plan.md`).
- [ ] Create the report: `.superskill/reports/qa-<slug>-<YYYY-MM-DD>.md` from `references/report-template.md`; screenshots under `.superskill/reports/screenshots/`.

### 1. Baseline

Load each in-scope page once at desktop and mobile width. Record: HTTP status, console errors, failed requests, horizontal overflow, an axe scan. This is the "before" picture; anything already broken here is reported as pre-existing, not as a regression of this change.

### 2. Charters (exploratory, time-boxed)

One charter per risk area before probing:

```
Charter: Explore <area/flow> with <data/persona/device> to discover <risk>.
Source:  <acceptance criterion / PRD section / diff file>
Budget:  <15-30 min or N probes>
```

Derive charters from acceptance criteria first, then from risk: money, auth and permissions, data loss, first-run experience, anything in this diff. Charter library and heuristics: `references/exploratory-charters.md`.

### 3. Explore - every flow, every time

- **Happy path** end to end, including the success/confirmation state.
- **States:** loading (slow the network), empty, error (force a 500), partial data, very long content, many items.
- **Input abuse:** empty, whitespace, max length + 1, unicode/emoji/RTL, pasted rich text, `<script>` strings (must render as text), negative/huge numbers, past/future dates.
- **Interaction:** double-click submit, back button mid-flow, refresh mid-flow, two tabs, offline, session expiry.
- **Viewports:** ~375 px, ~768 px, ~1280 px+. Touch targets, overflow, sticky elements covering content.
- **Accessibility:** keyboard-only pass (order, visible focus, no traps, Escape closes dialogs, focus returns), axe scan per changed page, labels and error announcements, 200% zoom, reduced motion.
- **Console and network:** no uncaught errors, no 4xx/5xx on the happy path, no secrets or PII in URLs/responses.
- **Copy:** matches the copy deck; no placeholders; links go where they say.
- **Performance smell:** slow interactions with no feedback, layout shift, huge images - measure with `performance-optimization` if suspicious.

Capture evidence as you go: screenshot path, URL, viewport, exact steps, console/network lines.

### 4. Triage

| Severity | Definition | Example |
|---|---|---|
| **Critical** | Blocks a core flow, loses data, security exposure, crash | Checkout submit errors; another user's data visible |
| **High** | Major feature broken, no workaround | Upload silently fails; auth redirect loop |
| **Medium** | Works with noticeable problems; workaround exists | Layout broken on mobile only; missing validation |
| **Low** | Cosmetic / polish | 1 px misalignment; inconsistent hover |

Categories: functional, visual, UX, content, accessibility, performance, console/network, security. Default fix tier: Critical + High + Medium; Low is reported as deferred unless the PM says otherwise. Out-of-scope or other-discipline issues become follow-ups, not drive-by fixes.

### 5. Fix loop (fix mode), one issue at a time

1. **Reproduce** with exact steps; minimize to the smallest repro.
2. **Root cause** per `systematic-debugging`. Environment problems and unclear contracts are not product bugs - report them, do not "fix" around them.
3. **Regression test first** at the lowest level that shows the bug (unit/component if possible; Playwright if the bug lives in the flow). Run it: it must fail for the reported reason (`test-driven-development`).
4. **Minimal fix** in the responsible files only.
5. **Re-verify:** regression test green, full suite green, original browser repro passes (fresh "after" screenshot).
6. **Commit** fix + test together: `fix(<scope>): <what> (QA-003)` (`git-workflow`).
7. **Classify:** `verified` (all of step 5) / `best-effort` (partly verified - say what is missing) / `reverted` (failed twice or caused a regression: undo only this fix, keep the failing test as evidence in the report, mark deferred).

**Stop and report** after 2 reverts, after any change outside the responsible files, or when only Low issues remain. Agree a per-session cap with the PM; do not grind.

### 6. Final pass

Re-run every charter's happy path and every fixed issue's repro on the final commit. Compare console/network health and axe results to the baseline. Anything new is a regression - report it.

### 7. Report

Fill `references/report-template.md`: summary counts, charters, issues with evidence, fixes with commits and RED->GREEN, accessibility results, and a **Not covered** section (browsers, devices, flows not tested, and why).

## APIs and CLIs without a UI

Same loop - charters, probes, triage, regression test, fix, re-verify - with a different "browser":

```bash
# API: status, problem type and timing for a boundary probe
curl -sS -X POST http://localhost:3000/api/invites -H 'content-type: application/json' \
  -d '{"email":"","role":"owner"}' -w '\n%{http_code} %{time_total}s\n'
# expect 422 application/problem+json with a field error - not 500, not 201

# CLI: exit code and stderr for bad input
./bin/acme import --file missing.csv; echo "exit=$?"     # expect non-zero and a readable message
```

- Probe each documented input rule with a request that breaks only that rule and satisfies every other.
- Compare every response to the contract in `docs/superskill/contracts/` (`api-design`): status, body shape, problem `type`, headers (pagination, `Retry-After`, caching).
- Check authorization by swapping tokens between two seeded users/tenants on every object URL.
- Record the exact command and output as evidence; regression tests are integration tests at the API level.

## Worked example (one issue)

```
QA-002  High  functional  /signup  375x812 (Pixel 7 profile)
Steps:     1. Open /signup  2. Fill email  3. Double-tap "Sign up"
Expected:  one account, "Saved"
Actual:    two POST /api/signup; second returns 409; UI shows "Something went wrong"
Evidence:  screenshots/qa-002-before.png; network: 201 then 409 POST /api/signup
Root cause: submit handler has no in-flight guard; button not disabled while pending (SignupForm.tsx:41)
Test:      e2e 'double click submits once' - RED (calls = 2), after fix GREEN (calls = 1)
Fix:       a1b2c3d  SignupForm.tsx:41 disable button + ignore submits while pending
Status:    verified (suite green, after screenshot screenshots/qa-002-after.png)
```

The regression test is recipe "Double submit" in `references/playwright-recipes.md`.

## Common rationalizations

| Excuse | Reality |
|---|---|
| "Unit tests pass, so the UI works" | Different question. Open the browser. |
| "Happy path works, ship it" | Users live in empty, error and slow states. |
| "I'll fix this one quickly without a test" | It comes back. Test first. |
| "Fix it in the component that shows the error" | Fix where the bad data or state originates. |
| "While I'm here, I'll fix this unrelated thing" | Follow-up. Keep fix commits attributable. |
| "Couldn't reproduce, probably fine" | Report "not reproduced" with what you tried. |
| "No browser available, I'll describe what it would show" | Report it as not verified. Never simulate evidence. |
| "Low severity, skip the report" | Report it as deferred; the PM decides. |
| "Add a retry to the flaky E2E" | Find the race (`systematic-debugging`, condition-based waiting). |
| "axe passed, accessibility is done" | Automated scans catch a subset of WCAG issues. Do the keyboard pass. |

## Red flags - STOP

- Claiming a UI works with no screenshot or browser output.
- Editing product code in report-only mode.
- A fix commit without a regression test, or a test that never failed.
- `waitForTimeout` / sleeps in a regression test.
- Typing real credentials, or acting in the user's other browser tabs.
- More than 2 reverts and still going.

## Quick reference

| Need | Recipe (`references/playwright-recipes.md`) |
|---|---|
| Fail on console errors / failed requests | Guard fixture |
| Force 500 / slow network / offline | `page.route` + `route.fulfill`, delayed route, `context.setOffline(true)` |
| Accessibility scan | `@axe-core/playwright` with WCAG 2.2 AA tags |
| Keyboard order | `page.keyboard.press('Tab')` + `toBeFocused()` |
| Viewports | Projects with `devices[...]`, or the exploration script |
| Frozen time | `page.clock.setFixedTime(...)` |
| Double submit | `dblclick()` + request counter |
| Evidence | `page.screenshot({ path, fullPage: true })`, `trace: 'retain-on-failure'` |

## Integration

- **Before:** `test-driven-development` (regression tests), `frontend-architecture` (states, budgets), `copywriting` (copy deck), `writing-plans` (test plan per feature).
- **During:** `systematic-debugging` (root cause), `performance-optimization` (measured slowness), `security-hardening` (anything exposing data).
- **After:** `verification-before-completion` (UI evidence), `code-review` (UX & a11y lens), `shipping-releases` (Gate C uses this report).
- **Shared assets:** `../superskill/templates/test-plan.md`, `../superskill/templates/report.md`.
- **References:** `references/playwright-recipes.md`, `references/exploratory-charters.md`, `references/report-template.md`.

Adapted from garrytan/gstack qa and qa-only (MIT).
