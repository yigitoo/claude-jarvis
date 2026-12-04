# QA - Real-Browser Testing

## Purpose / When to use

Use the product the way a user would - in a real browser, against a running build - find what is broken, and (in fix mode) fix each issue at its root with a regression test. Unit tests prove functions; QA proves the product.

Use:

- Before Gate C (release readiness) for any M/L work with UI.
- After a frontend work order that changes a user flow (as part of review or as its own `role: qa` work order).
- When a user reports "it's broken on the site" - reproduce here first, then `playbooks/engineering/debugging.md`.
- For APIs/CLIs without a UI: the same loop with `curl`/HTTP client or the CLI as the "browser".

Two modes:

| Mode | Does | Use when |
|---|---|---|
| **Fix** (default) | Explore -> triage -> reproduce -> regression test -> root-cause fix -> re-verify | You own the code and have a clean tree |
| **Report-only** | Explore -> triage -> report. Never edits product code or tests | Auditing someone else's branch, pre-release sweep, the PM wants a list first |

## Iron Law

```
NO BUG IS FIXED UNTIL IT IS REPRODUCED, COVERED BY A FAILING TEST, AND RE-VERIFIED IN THE BROWSER.
```

## Tools

Prefer, in order of what is available:

1. **Claude in Chrome** (browser extension tools) - the user's real Chrome; good for exploratory passes and authenticated flows the user has already logged into. Work in a new tab; never touch the user's other tabs; stop and ask before purchases, sending messages, or changing account settings.
2. **Playwright** - scripted and repeatable: a Playwright MCP server if configured, or `npx playwright test` / a short script. Best for regression tests, multiple viewports, and CI.
3. **Built-in browser pane** or any headless browser the environment offers.
4. No browser at all: say so, run HTTP-level checks, and mark browser checks as not done in the report. Do not claim UI verification you did not perform.

Never type real credentials yourself. Use seeded test accounts or a session the user set up.

## Process

### 0. Setup

- Clean tree (`git status --porcelain` empty) in fix mode. Dirty? Ask: commit, stash, or abort.
- Start the app the documented way (README, `package.json` scripts, `docker compose up`); note the URL and commit SHA.
- Seed data: a normal account, an empty account, and a "worst-case" account (long names, unicode, many items, zero items).
- Create the report file: `.superskill/reports/qa-<slug>-<YYYY-MM-DD>.md` (see Report below).

### 1. Charter (exploratory, time-boxed)

Write one charter per area before probing:

```
Charter: Explore <area/flow> with <data/persona/device> to discover <risk>.
Source:  <PRD section / acceptance criteria / work order>
Budget:  <15-30 min or N probes>
```

Derive charters from the acceptance criteria first, then from risk: money, auth, data loss, first-run experience, anything that changed in this diff.

### 2. Explore - what to try on every flow

- **Happy path** end to end, including the confirmation/success state.
- **States**: loading (throttle the network), empty, error (kill the API / force 500), partial data, very long content, many items (pagination, virtualization).
- **Input abuse**: empty, whitespace, max length + 1, unicode/emoji/RTL, pasted rich text, HTML/script strings (should render as text), negative and huge numbers, past/future dates.
- **Interaction**: double-click submit, back button mid-flow, refresh mid-flow, two tabs, slow 3G, offline, session expiry.
- **Viewports**: ~375px mobile, ~768px tablet, ~1280px+ desktop. Touch targets, overflow, sticky elements covering content.
- **Accessibility**: keyboard-only pass (tab order, visible focus, no traps, Escape closes dialogs), automated scan (axe or equivalent) on each changed page, form labels and error announcements, contrast, zoom to 200%, reduced motion respected.
- **Console and network**: no uncaught errors, no failed requests, no 4xx/5xx on the happy path, no secrets or PII in URLs or responses.
- **Copy**: matches the copy deck, no placeholder text, no truncation, links go where they say.
- **Performance smell**: slow interactions with no feedback, layout shift when content loads, huge images. Measure if suspicious (`playbooks/frontend/frontend.md` budgets).

Capture evidence as you go: screenshot (path), URL, viewport, steps, console/network lines.

### 3. Triage

| Severity | Definition | Example |
|---|---|---|
| **Critical** | Blocks a core flow, loses data, security exposure, crash | Checkout submit errors; another user's data visible |
| **High** | Major feature broken, no workaround | Upload silently fails; auth redirect loop |
| **Medium** | Works with noticeable problems; workaround exists | Layout broken on mobile only; missing validation |
| **Low** | Cosmetic / polish | 1px misalignment; inconsistent hover |

Categories: functional, visual, UX, content, accessibility, performance, console/network, security.

Fix tier: by default fix Critical + High + Medium; Low goes to the report as deferred unless the PM says otherwise. Anything outside this work order's scope or owned by another discipline becomes a follow-up, not a drive-by fix.

### 4. Fix loop (fix mode only), one issue at a time

1. **Reproduce** with exact steps; minimize to the smallest repro.
2. **Root cause** per `playbooks/engineering/debugging.md`. Environment problems and unclear contracts are not product bugs - report them, do not "fix" around them.
3. **Regression test first** at the lowest level that shows the bug (unit/component if possible, Playwright E2E if the bug lives in the flow). Run it: it must fail for the reported reason.
4. **Minimal fix** in the responsible files only.
5. **Re-verify**: regression test green, full suite green, and the original browser repro now passes (fresh screenshot).
6. **Commit** fix + test together: `fix(<scope>): <what> (QA-003)`.
7. **Classify**: `verified` (all of step 5), `best-effort` (partially verified - say what is missing), or `reverted` (fix failed twice or caused a regression - undo only this fix, keep the failing test marked skipped with a reason or in the report, mark deferred).

**Stop and report** after 2 reverts, after any change outside the responsible files, or when the remaining issues are all Low. Hard cap per session: decide with the PM; do not grind indefinitely.

### 5. Final pass

Re-run every charter's happy path and every fixed issue's repro on the final commit. Compare console/network health to the start. Any new problem is a regression - report it.

## Report format

```
# QA Report - <app/flow>
Date / Commit / URL / Mode (fix|report-only) / Tool (Chrome|Playwright|...) / Viewports

## Summary
Critical 0 | High 1 | Medium 2 | Low 3   -> fixed 3 (verified 3), deferred 3
Top issues: QA-001 ..., QA-002 ...

## Charters
- C1 Explore signup with empty/unicode/long inputs to find validation gaps - 20 min - done

## Issues
### QA-001 <title>
Severity: High   Category: functional   URL: /settings/billing   Viewport: 375x812
Steps: 1. ... 2. ... 3. ...
Expected: ...   Actual: ...
Evidence: screenshots/qa-001-before.png, console: "TypeError: ..."
Root cause: <one line>            (fix mode)
Fix: <commit sha> <file:line>      Regression test: <test name> RED->GREEN
Status: verified | best-effort | reverted | deferred

## Accessibility
axe: 0 violations on /, /signup, /settings (or list). Keyboard pass: ok / issues QA-00x.

## Not covered
<flows, browsers, devices, or checks not done, and why>
```

## Red flags

| Thought | Reality |
|---|---|
| "Unit tests pass, so the UI works" | Different question. Open the browser. |
| "Happy path works, ship it" | Users live in empty, error and slow states. |
| "I'll fix this one quickly without a test" | It comes back. Test first. |
| "Fix it in the component that shows the error" | Fix where the bad data or state originates. |
| "While I'm here, I'll fix this unrelated thing" | Follow-up. Keep fix commits attributable. |
| "Couldn't reproduce, probably fine" | Record it as not reproduced with what you tried. |
| "No browser available, I'll describe what it would show" | Say it was not verified. Never simulate evidence. |
| "Low-severity cosmetic, skip the report" | Report it as deferred; the PM decides. |

## Outputs

- `.superskill/reports/qa-<slug>-<date>.md` with screenshots under `.superskill/reports/screenshots/`.
- Fix commits with regression tests (fix mode).
- Follow-up items for the PM board.

## Related

- `playbooks/engineering/debugging.md` - root cause.
- `playbooks/engineering/tdd.md` - regression tests.
- `playbooks/engineering/verification.md` - what counts as evidence.
- `playbooks/frontend/frontend.md` - a11y and performance targets.
- `playbooks/pm/delivery.md` - Gate C uses this report.
- `templates/test-plan.md` - planned test coverage this run checks against.

Adapted from garrytan/gstack qa and qa-only (MIT).
