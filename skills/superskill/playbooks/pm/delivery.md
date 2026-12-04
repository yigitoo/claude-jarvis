# Delivery - release readiness, ship, deploy, learn

Phases 6-8 from the PM's seat. The PM runs **Gate C** (release readiness), assembles the PR with its evidence, writes release notes and the changelog, coordinates deploy, canary and rollback, and closes the loop with post-launch checks and a retro.

## Purpose / When to use

- "Ship / release / deploy / launch it" requests (Release mode).
- After orchestration finished and the final whole-branch review is clean (`playbooks/pm/orchestration.md`).
- S work uses the PR and verification parts only; M and L run everything.

## Iron Law

```
NOTHING SHIPS WITHOUT A CHECK RECORD: EVERY GATE C ITEM IS EITHER PASSED WITH
EVIDENCE FROM THIS SESSION, OR WAIVED BY THE USER BY NAME.
Merging, deploying, publishing and tagging are stop conditions - the user says go.
```

## Gate C - release readiness checklist

Run each check fresh (`playbooks/engineering/verification.md`); paste the command and the result into the check record. "Should pass" is not evidence.

**Scope and acceptance**
- [ ] Every PRD Must story is implemented; every acceptance criterion maps to a passing test (list them)
- [ ] Nothing shipped that is not in the PRD or a logged ruling (scope drift check against the plan)
- [ ] All work orders `done`; parked findings and rulings listed for the user

**Quality**
- [ ] Full test suite passes; lint and type checks clean; build succeeds
- [ ] Contract tests pass (implementation matches `docs/superskill/contracts/`)
- [ ] Final whole-branch review clean or residuals adjudicated (`playbooks/engineering/code-review.md`)
- [ ] QA of the real flows in a browser or real client (`playbooks/engineering/qa.md`)
- [ ] Accessibility: WCAG 2.2 AA checks on changed UI (automated + keyboard pass)
- [ ] Performance budgets met (Core Web Vitals for web, p95 targets from the PRD for APIs)

**Safety**
- [ ] Security checklist for the change (`playbooks/backend/security.md`); no secrets in the diff; dependencies audited
- [ ] Migrations are backward compatible (expand/contract) and tested on a copy of real-shaped data; backup/restore known
- [ ] Feature flag or kill switch for risky paths; rollback plan written and tested where possible

**Operability and launch**
- [ ] Logs, metrics, traces, dashboards and alerts for new paths (`playbooks/backend/operations.md`)
- [ ] Analytics events from the PRD's metrics plan fire correctly (`playbooks/pm/metrics.md`)
- [ ] Docs updated: README, API reference, help content, changelog
- [ ] Release notes drafted; launch plan ready if marketed (`playbooks/marketing/launch.md`)

Present the result as one message: passed items with evidence, failed items with fix plan, items you propose to waive and why. Gate C passes on the user's explicit go.

## The PR

Branch names, commits and merge strategy follow `playbooks/engineering/git-workflow.md`. Commit messages use **Conventional Commits 1.0.0**: `type(scope): description`, e.g. `feat(invoices): send draft invoice by email`, `fix(auth): refresh token race`; `BREAKING CHANGE:` footer or `!` after the type for breaking changes.

PR body from `templates/pr-body.md`:

```markdown
## What and why
<user-visible change in plain words> - PRD: docs/superskill/prd/<slug>.md

## Changes
- <grouped by area; link work orders WO-xxxx>

## Check record
| Check | Command / method | Result | When |
|---|---|---|---|
| Unit + integration tests | `npm test` | 214 passed, 0 failed | this session |
| Types / lint | `npm run typecheck && npm run lint` | clean | this session |
| Contract tests | `npm run test:contract` | 18 passed | this session |
| Review | final whole-branch review | clean, 2 minors deferred | <date> |
| QA | Playwright e2e + manual flow | 6 flows pass, screenshots in PR | this session |
| A11y | axe + keyboard pass | 0 serious issues | this session |
| Security | checklist + dependency audit | no high/critical | this session |

## Rulings made during build
- Ruling: <what> - <why> - <cost if wrong>

## Risk and rollback
<flag name, migration notes, how to roll back>

## Not in this PR
<deferred items, follow-ups>
```

The check record is the PR's receipt: a reviewer can see what was proven and how, without re-running everything. Never fill it from memory or from an agent's report alone.

## Versioning, changelog, release notes

- **SemVer 2.0.0** for anything others depend on (libraries, APIs, CLIs, apps with public versions): MAJOR for incompatible changes, MINOR for backward-compatible features, PATCH for backward-compatible fixes. With Conventional Commits: `feat` -> MINOR, `fix` -> PATCH, `BREAKING CHANGE` -> MAJOR. Never bump a version silently - propose it in Gate C.
- **Changelog** in Keep a Changelog 1.1.0 format: newest first, an `[Unreleased]` section, entries grouped under Added, Changed, Deprecated, Removed, Fixed, Security, dates as YYYY-MM-DD. Written for humans, not a commit dump. Never delete or regenerate past entries; edit wording only.
- **Release notes** (`templates/release-notes.md` -> `docs/superskill/releases/<version-or-date>.md`): what users can now do and why it matters, in their words; how to use it; breaking changes and migration steps; known issues. Marketing reuses them for the launch (`playbooks/marketing/launch.md`).
- **Docs sweep**: for each new or changed public surface (endpoint, command, flag, config, screen), check reference, how-to and getting-started docs cover it. Flag gaps; do not mass-generate docs nobody asked for.

## Deploy

Ask before each step that leaves the workspace (merge, tag, deploy, publish). Then:

1. Merge per the repo's strategy after CI is green on the final commit.
2. Deploy using the project's mechanism (CI workflow, platform CLI, auto-deploy on merge). Wait for the deploy to finish and confirm the running version/commit - a merge is not a deploy, and HTTP 200 on the homepage is not health.
3. Prefer progressive exposure for risky changes: feature flag to internal users, then a percentage, then everyone; or canary/blue-green where infrastructure allows (`playbooks/backend/operations.md`).
4. Run migrations in the order the plan set (expand before code, contract after).

## Canary and post-deploy checks

For the first minutes to hours after deploy, compare against a pre-deploy baseline:

| Signal | Alert when |
|---|---|
| Key pages / endpoints | Fail to load or return errors |
| New console or server errors | Errors not present in the baseline |
| Latency | p95 (or page load) clearly worse than baseline, e.g. more than 2x |
| Error rate / SLO burn | Above the alert threshold in `playbooks/backend/operations.md` |
| Business events | Signup, checkout or the feature's core event drops to zero or far below normal |

Alert on changes vs the baseline, not absolutes. Confirm a pattern across two consecutive checks before calling it - one blip is not an incident. On a confirmed critical signal, present options to the user: investigate, keep watching, roll back.

## Rollback

Decide the rollback path *before* deploy and write it in the PR:

- Flag off (fastest, preferred for new features).
- Redeploy the previous release/artifact.
- Revert commit(s) through a normal PR when the base branch is protected; never force-push shared history.
- Data changes: forward-fix unless a tested down-migration or restore exists.

A rollback is done only when the previous version is running and health checks pass. Record what happened for the retro.

## Post-launch (Learn)

- Day 1: canary report, error and support queue check, analytics events arriving.
- Week 1-2: success and guardrail metrics vs PRD targets (`playbooks/pm/metrics.md`); collect qualitative feedback.
- Decide: iterate, expand, hold, or roll back the bet. Feed new items into `playbooks/pm/prioritization.md`.

## Retro

Within a week of release (or at the end of each L milestone), write `templates/retro.md` -> `docs/superskill/releases/<version>-retro.md`:

- **Outcome**: did metrics move? What did users actually do?
- **Delivery facts**: work orders planned vs shipped, fix-loop rounds, parked findings, rulings that turned out wrong, escaped defects, deploy/rollback events; DORA-style numbers if tracked.
- **What worked / what hurt**: specific, blameless, about the system not people.
- **Shortcut debt**: what we deferred and what it now costs.
- **Actions**: at most three, each with an owner and a date, added to the backlog.

## Red flags

| Thought | Reality |
|---|---|
| "Tests passed earlier, ship it" | Earlier is not evidence. Re-run for the check record. |
| "The PR body can just list commits" | The body carries the evidence and the rulings. |
| "Merged = shipped" | Deployed, verified healthy and measured = shipped. |
| "It's a small fix, no need for a rollback plan" | Small fixes break production too. One line costs nothing. |
| "I'll bump to 2.0, feels like a big release" | Versions follow compatibility, not feelings. |
| "Regenerate the changelog from git log" | Changelogs are for humans. Never clobber past entries. |
| "Retro later" | Later is never. Three actions, owners, dates, this week. |

## Outputs

- Gate C check record and user go
- PR with check record (`templates/pr-body.md`)
- Changelog entry, version bump (if applicable), `docs/superskill/releases/<version>.md`
- Canary/post-deploy report, rollback record if any
- Retro with up to three owned actions

## Related

- `playbooks/pm/orchestration.md` - what precedes Gate C
- `playbooks/pm/metrics.md` - post-launch measurement
- `playbooks/engineering/verification.md`, `playbooks/engineering/qa.md`, `playbooks/engineering/code-review.md`, `playbooks/engineering/git-workflow.md`
- `playbooks/backend/operations.md` - deploy strategies, SLOs, incidents
- `playbooks/marketing/launch.md`
- `templates/pr-body.md`, `templates/release-notes.md`, `templates/retro.md`

---
Adapted from garrytan/gstack `ship`, `document-release`, `land-and-deploy`, `canary`, `retro` (MIT).
