# PM: Delivery (Gate C, release, retro)

Get verified work to users safely: decide release readiness on evidence (**Gate C**), open a PR that carries its proof, ship with a rollback path, watch it land, and learn from it.

Release flow ideas adapted from gstack `/ship`, `/land-and-deploy`, `/canary`, `/document-release`, `/retro` (MIT); branch finishing from superpowers `finishing-a-development-branch` (MIT). See `NOTICE.md`.

## When to use

- All work orders are done and the final review is clean (`orchestration.md`).
- The user says "ship", "release", "deploy", "launch", "merge it".
- After a release: canary watch, release notes, retro (phase 8 Learn).

## The Iron Law

```
NO RELEASE WITHOUT FRESH EVIDENCE FOR EVERY GATE C ITEM AND A TESTED WAY BACK.
```

"Should be fine" is not evidence. Every line of the check record is a command you ran in this session, with its result.

## Gate C - release readiness

Run each check now (not from earlier memory) and record the result. Items that do not apply are marked `n/a` with a reason.

| Area | Check | Evidence |
|---|---|---|
| Scope | Every PRD Must story's acceptance criteria verified | criteria table: met / not met |
| Tests | Full suite passes; new behavior has tests | command + pass count |
| Types / lint / build | Clean production build | command output |
| Review | Final whole-branch review clean or findings parked with rulings | review record |
| QA | User-facing flows exercised in a real browser | `../engineering/qa.md` report |
| Contract | Implementation matches the frozen contract (schema validation / contract tests) | command output |
| Security | `../backend/security.md` checklist; no secrets in diff; dependency audit | audit output |
| Accessibility | WCAG 2.2 AA checks on changed UI (automated + keyboard pass) | tool output + notes |
| Performance | Budgets met (Core Web Vitals lab run, API p95 on key endpoints) | numbers |
| Data | Migrations tested forward; backward-compatible (expand/contract) or rollback tested | command output |
| Observability | Logs, metrics, traces, alerts for new paths; dashboards updated | links |
| Analytics | Events from the PRD fire with correct properties | event debugger output |
| Rollout | Feature flag / staged rollout plan; rollback steps written and tried in staging | runbook link |
| Docs | README, API docs, changelog, in-app help updated | diff |
| Marketing | Launch assets ready for the launch tier (`../marketing/launch.md`) | checklist |

Present the table to the user with a recommendation: **ship**, **ship behind a flag**, or **hold** (and what blocks). The user decides; record the decision.

## Process

### 1. Finish the branch

- Rebase or merge the base branch; re-run the suite after (a green run before the merge does not count).
- Commits follow Conventional Commits 1.0 (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`; `!` or `BREAKING CHANGE:` for breaking changes) - see `../engineering/git-workflow.md`.
- Decide the version bump with SemVer 2.0: breaking -> MAJOR, feature -> MINOR, fix -> PATCH (pre-1.0: be explicit with the user about what "breaking" means).

### 2. Open the PR with its receipt

Create the body from `../../templates/pr-body.md` (`node <skill-dir>/scripts/new.mjs pr "<title>"`). It contains:

- Summary (what and why, PRD link, story IDs)
- Changes by area (FE / BE / data / MKT)
- **Check record:** the Gate C table with the exact commands and results
- Screenshots or recordings for UI changes; API examples for endpoints
- Risk and rollback: what could go wrong, how to detect it, how to undo it
- Follow-ups (parked findings, deferred scope)

Pushing a branch and opening a PR are side effects outside the workspace: do them when the user asked to ship, otherwise ask first.

### 3. Documentation and changelog

- Update `CHANGELOG.md` in Keep a Changelog format: an `## [x.y.z] - YYYY-MM-DD` section with `Added`, `Changed`, `Deprecated`, `Removed`, `Fixed`, `Security`.
- Write user-facing release notes from `../../templates/release-notes.md` into `docs/superskill/releases/<version>.md`: what changed for users, in their language, with migration steps if any. Marketing adapts them for announcements.
- Audit docs the diff makes stale (README setup steps, API reference, env vars, screenshots).

### 4. Deploy

Follow the project's existing deploy path; do not invent a new one. Prefer, in order:

1. **Feature flag** off by default -> deploy -> enable for internal users -> percentage rollout.
2. **Canary / staged rollout** where the platform supports it.
3. **Blue/green** or platform preview -> promote.

Migrations: expand before deploy, contract after the new code is stable (`../backend/data.md`). Deploying, merging to main, and enabling flags for real users need the user's go-ahead unless they already gave it for this release.

### 5. Watch it land (canary)

For the first hour (or the first meaningful traffic), compare against the pre-deploy baseline:

- Error rate and new error types; p95 latency of touched endpoints; SLO burn rate (`../backend/operations.md`).
- Key pages load and render; browser console clean; the main flow works end to end (`../engineering/qa.md` smoke).
- Business signal: the PRD's primary event is firing.

**Roll back first, debug second** if a guardrail breaks: flip the flag off or redeploy the previous version, confirm recovery, then investigate with `../engineering/debugging.md`. Record the incident; it counts toward change fail rate and failed deployment recovery time.

### 6. Announce

Hand off to Marketing for the launch tier (`../marketing/launch.md`). Internal announcement: what shipped, who it is for, how to try it, known limitations.

### 7. Learn (retro)

One to two weeks after release (or at the end of an L project), write `../../templates/retro.md` into `docs/superskill/releases/<version>-retro.md`:

- **Outcome:** primary metric and guardrails vs. targets (`metrics.md`). Did it work?
- **Delivery:** planned vs. actual scope, rulings that turned out wrong, rework, escaped defects.
- **DORA snapshot** where measurable: deployment frequency, change lead time, failed deployment recovery time, change fail rate, deployment rework rate.
- **Keep / change / try:** at most three concrete actions, each with an owner. Delete what loses: processes or features that did not earn their cost.
- **Next bets:** update Now / Next / Later (`prioritization.md`).

## Checklist

- [ ] Gate C table filled with fresh evidence; user decided
- [ ] Branch up to date; suite green after merge; version bump chosen
- [ ] PR body with check record, risk, rollback
- [ ] CHANGELOG and release notes; stale docs fixed
- [ ] Deploy behind flag/canary; migrations expand-then-contract
- [ ] Canary watched; rollback ready and tried
- [ ] Marketing handoff; retro scheduled and written

## Red flags

| Thought | Reality |
|---|---|
| "Tests passed yesterday" | Run them now, after the merge. |
| "Rollback? We'll just fix forward" | Fixing forward under pressure is how incidents grow. Have the way back ready. |
| "Small change, skip the canary" | Small changes cause most incidents because nobody watches them. |
| "Release notes = the commit list" | Users need outcomes in their words. Commits go in the changelog at most. |
| "I'll push and open the PR to save time" | Outside-the-workspace side effect. Only when the user asked to ship. |
| "Retro is optional" | It is where the metric tells you if the product worked. Phase 8 is not optional for L. |

## Outputs

- Gate C record, PR with receipt, CHANGELOG, `releases/<version>.md`, deploy + canary notes, retro.

## Links

- [orchestration.md](orchestration.md), [metrics.md](metrics.md), [prioritization.md](prioritization.md)
- [../engineering/verification.md](../engineering/verification.md), [../engineering/qa.md](../engineering/qa.md), [../engineering/git-workflow.md](../engineering/git-workflow.md)
- [../backend/operations.md](../backend/operations.md), [../backend/data.md](../backend/data.md), [../marketing/launch.md](../marketing/launch.md)
- Templates: [../../templates/pr-body.md](../../templates/pr-body.md), [../../templates/release-notes.md](../../templates/release-notes.md), [../../templates/retro.md](../../templates/retro.md)
