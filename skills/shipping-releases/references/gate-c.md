# Gate C - release readiness check record

Part of `shipping-releases` (step 1). Every item is **passed with evidence from this session** or **waived by the user by name**. Write the record to `.superskill/reports/gate-c-<slug>.md` and copy the summary table into the PR body.

## Record format

```markdown
| # | Check | Command / method | Result | Evidence |
|---|---|---|---|---|
| 1 | Full test suite | `npm test` | PASS 214/214 | output tail below |
| 2 | Perf: overdue list p95 | `k6 run perf/overdue.js` (staging, 50 rps, 5 min) | FAIL 410 ms > 300 ms | summary below |
| 3 | Mobile Lighthouse | - | WAIVE PROPOSED | no mobile UI changed |
```

Results: PASS, FAIL (with the fix plan), N/A (with the reason), WAIVE PROPOSED (user decides), WAIVED (user said so, with date).

## Checklist

Adapt commands to the project (`node ../superskill/scripts/detect-stack.mjs` lists test, lint and build scripts).

### Scope and acceptance
- [ ] Every PRD Must story is implemented. List story -> work order -> status.
- [ ] Every acceptance criterion maps to a passing test. List criterion -> test name.
- [ ] No scope drift: `git diff --stat $(git merge-base main HEAD)..HEAD` touches only areas in the plan or in a ruling.
- [ ] All work orders `done` (`node ../superskill/scripts/board.mjs`); parked findings and rulings listed for the user.

### Quality
- [ ] Full test suite, lint, type check, production build - each command and its result.
- [ ] Contract tests: implementation matches `docs/superskill/contracts/`.
- [ ] Final whole-branch review clean or residuals adjudicated (from the orchestration report).
- [ ] QA of the real flows in a browser or real client (`browser-qa`): each PRD story's happy path and its main failure path.
- [ ] Accessibility on changed UI: automated (axe or Lighthouse) plus a keyboard-only pass; WCAG 2.2 AA.
- [ ] Performance: Core Web Vitals for changed web pages (LCP <= 2.5 s, INP <= 200 ms, CLS <= 0.1 at p75 are the "good" thresholds); PRD p95 targets for APIs, measured, not estimated.

### Safety
- [ ] Security checklist for the change (`security-hardening`): authz on every new endpoint, input validation, no injection paths.
- [ ] No secrets in the diff (`git diff ... | grep -nE "(api[_-]?key|secret|token|password)\s*[:=]"` plus the repo's secret scanner if any).
- [ ] Dependency audit: no high or critical advisories in runtime dependencies (e.g. `npm audit --omit=dev`, `pip-audit`, `cargo audit`).
- [ ] Migrations are expand/contract, ran against a copy of real-shaped data, and backup/restore is known (`data-modeling`).
- [ ] Feature flag or kill switch for risky paths; rollback steps written and, where possible, rehearsed.

### Operability and launch
- [ ] Logs, metrics, traces for new paths; dashboards and alerts exist (`operations-sre`).
- [ ] Analytics events from the PRD's instrumentation plan arrive with the right properties in staging (`product-metrics`).
- [ ] Docs: README, API reference, help content updated for every changed public surface.
- [ ] Changelog `[Unreleased]` entries written; release notes drafted; version bump proposed.
- [ ] Launch plan ready if marketed (`launch-planning`).

## Evidence discipline

- Run the command, read the whole output, then write the result. Exit code 0 with a skipped suite is not a pass - check the counts.
- Paste the output tail (last 10-20 lines) into the record, not the whole log.
- Timestamps: "this session" means after the last commit on the branch. A commit after a check invalidates that check.
- An agent's report is a claim. If the only evidence for an item is a report, run it yourself.

## Waivers

Only the user waives. Propose a waiver with the reason and the risk:

```
Propose to waive: mobile Lighthouse run - no mobile layout changed in this PR (diff touches
only the API and the desktop invoice page) - risk: a shared CSS change I missed; low.
```

Record the waiver in the record and the ledger: `Gate C: waived mobile Lighthouse (user, 2026-12-04)`.

## S-size shortcut

For S work, Gate C is: tests, lint/types, build, a manual check of the changed behavior, and a PR with that evidence. Say "S-size release: reduced Gate C" in the PR.
