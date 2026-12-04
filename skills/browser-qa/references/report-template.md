# QA report template

Part of `browser-qa`. Copy the block below to `.superskill/reports/qa-<slug>-<YYYY-MM-DD>.md`; screenshots go to `.superskill/reports/screenshots/`. Never overwrite a previous report - a regression run writes a new file and links the old one.

Rules: every issue has steps, expected, actual and evidence; every "verified" fix has a commit and a RED->GREEN test; everything not tested is listed under "Not covered". Empty sections say "none".

````markdown
# QA report - <app / flow>

| Field | Value |
|---|---|
| Date | YYYY-MM-DD |
| Commit | <short sha> (<branch>) |
| URL | <base url> |
| Mode | fix / report-only / regression (baseline: <previous report path>) |
| Tool | Playwright <version> / Claude in Chrome / other |
| Browsers | chromium <version>[, firefox, webkit] |
| Viewports | 375x812, 768x1024, 1280x800 |
| Scope | <routes / flows; from diff + acceptance criteria + test plan> |
| Time spent | <minutes> |

## Summary

Critical 0 | High 1 | Medium 2 | Low 3  ->  fixed 3 (verified 3), deferred 3
Top issues:
1. QA-001 <title> - <one line>
2. QA-002 <title> - <one line>
Verdict for Gate C: PASS | FAIL (<open Critical/High>) | PASS WITH CONCERNS (<list>)

## Baseline (before)

| Page | Status | Console errors | Failed requests | Overflow-x | axe violations |
|---|---|---|---|---|---|
| / | 200 | 0 | 0 | no | 0 |

## Charters

| # | Charter | Budget | Result |
|---|---|---|---|
| C1 | Explore signup with empty/unicode/long inputs to discover validation gaps | 20 min | done |

## Issues

### QA-001 <short title>

| Field | Value |
|---|---|
| Severity | critical / high / medium / low |
| Category | functional / visual / ux / content / accessibility / performance / console-network / security |
| URL | /settings/billing |
| Viewport / browser | 375x812, chromium |
| Charter | C2 |

Steps:
1. ...
2. ...
3. ...

Expected: ...
Actual: ...
Evidence: screenshots/qa-001-before.png; console: `TypeError: ...`; network: `500 POST /api/plan`; trace: test-results/.../trace.zip

Root cause (fix mode): <one line, file:line>
Regression test: <name> - RED: <failing line>; GREEN: <passing line>
Fix: <commit sha> <file:line>
After: screenshots/qa-001-after.png
Status: verified | best-effort (<what is unverified>) | reverted (<why>) | deferred (<why>)

## Fixes applied

| Issue | Status | Commit | Files | Test |
|---|---|---|---|---|
| QA-001 | verified | a1b2c3d | src/billing/PlanForm.tsx | e2e 'plan change shows invoice preview' |

## Accessibility

axe (WCAG 2.0/2.1/2.2 A+AA tags): <page: 0 violations | list>
Keyboard pass: <pages> - order ok / focus visible / no traps / Escape closes dialogs / focus returns - or issues QA-00x
Zoom 200% and reflow at 320 px: <result>
Reduced motion: <result>
Screen reader spot check: <done with which reader / not done>

## Final pass (after fixes)

| Check | Before | After |
|---|---|---|
| Console errors (in-scope pages) | 3 | 0 |
| Failed requests | 1 | 0 |
| axe violations | 2 | 0 |
| Charters re-run | - | C1-C5 happy paths pass |

New regressions: none | <list>

## Not covered

- <browser/device/flow/check not done> - <why> - <who could do it>

## Follow-ups

- <deferred issue or out-of-scope finding> - <suggested owner/skill>
````

## Severity and status vocabulary

| Severity | Definition |
|---|---|
| critical | Blocks a core flow, loses data, security exposure, crash |
| high | Major feature broken, no workaround |
| medium | Works with noticeable problems; workaround exists |
| low | Cosmetic / polish |

| Status | Meaning |
|---|---|
| verified | Regression test RED->GREEN, full suite green, browser repro passes on the final commit |
| best-effort | Fixed but part of the verification could not run (say which part) |
| reverted | Fix failed twice or regressed something; only this fix undone; failing test kept as evidence |
| deferred | Not fixed in this session (Low tier, out of scope, needs a decision) |

Adapted from garrytan/gstack qa report template (MIT).
