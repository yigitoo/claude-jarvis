---
name: shipping-releases
description: Use when finished work is heading to users - "ship it", "release", "deploy", "open the PR", "merge", "cut a version", "write the changelog", "is it ready to launch", a post-deploy "is it healthy", "roll back" or "retro".
contract: "Check record:"
---

# Shipping Releases

## Overview

Shipping is not merging. A change is shipped when it is deployed, verified healthy against a baseline, and measured - and every claim on the way there has fresh evidence behind it.

**Core principle:** nothing ships on memory or on an agent's report. Every readiness item is passed with evidence from this session, or waived by the user by name - and every step that leaves the workspace waits for the user's go.

Phases 6-8 of the superskill pipeline from the PM's seat: **Gate C** (release readiness), the PR, versioning and release notes, deploy, canary and rollback, learn and retro.

## When to use

- "Ship / release / deploy / launch / merge / tag / publish" requests.
- After `orchestrating-agents` finished and the final whole-branch review is clean or adjudicated.
- Post-deploy: "is it healthy", "something looks off", "roll it back".
- A week after a release, or at the end of an L milestone: the retro.
- **S** work uses the PR and verification parts only. **M** and **L** run everything.

**Do not use** to finish implementation (that is `orchestrating-agents`), or for incident response beyond rollback (`operations-sre`).

## Core rule

Nothing ships without a check record: every Gate C item is passed with evidence from this session, or waived by the user by name. Merging, deploying, publishing, tagging and announcing are stop conditions - the user says go, each time.

## The process

```
1 Gate C check record -> 2 user go -> 3 PR -> 4 version + changelog + notes + docs
  -> 5 merge (go) -> 6 deploy (go) -> 7 canary -> 8 (rollback if needed)
  -> 9 learn (day 1, week 1-2) -> 10 retro
```

### 1. Gate C - run the check record

Run each check **fresh** (`verification-before-completion`); paste the command and result. "Should pass" and "passed earlier" are not evidence. Full checklist with commands and the record format: `references/gate-c.md`.

| Area | Checks |
|---|---|
| Scope | Every PRD Must story implemented; each acceptance criterion mapped to a passing test; no scope drift vs plan and rulings; all work orders `done` |
| Quality | Full test suite, lint, types, build; contract tests; final review clean or adjudicated; QA of real flows (`browser-qa`); WCAG 2.2 AA on changed UI; performance budgets |
| Safety | Security checklist and dependency audit (`security-hardening`); no secrets in the diff; migrations expand/contract and tested on real-shaped data; flag or kill switch for risky paths; rollback plan written |
| Operability | Logs, metrics, traces, dashboards, alerts for new paths (`operations-sre`); analytics events fire (`product-metrics`) |
| Launch | Docs updated; changelog and release notes drafted; launch plan ready if marketed (`launch-planning`) |

### 2. Present Gate C - one message

```
Gate C - invoice reminders
Passed (evidence in PR body): 14/16
  tests 214/214, types+lint clean, build ok, contract 18/18, e2e 6 flows, axe 0 serious,
  dependency audit 0 high, events reminder_sent + invoice_paid arriving in staging
Failed: 1 - p95 GET /invoices?status=overdue is 410 ms (budget 300 ms) - fix: add index
  on (user_id, status, due_date), WO-0006, ~1 h
Propose to waive: 1 - Lighthouse run on mobile (no mobile UI changed) - you decide
Rulings made during build: 4 (listed in PR body)
Version: 1.4.0 (minor - new feature, no breaking change)
Reply: go (after WO-0006) | waive <item> | hold
```

Gate C passes only on the user's explicit go. Ledger: `Gate C: approved <date> - waived: <items or none>`.

### 3. The PR

Branches, commits and merge strategy per `git-workflow`. Body from `../superskill/templates/pr-body.md`:

```markdown
## What and why
Overdue invoices now remind clients automatically and stop once paid. PRD: docs/superskill/prd/invoice-reminders.md

## Changes
- Reminder schedule and daily job (WO-0001, WO-0002)
- Mark as paid: Stripe webhook + button (WO-0003, WO-0004)

## Check record
| Check | Command / method | Result | When |
|---|---|---|---|
| Unit + integration | `npm test` | 214 passed, 0 failed | this session |
| Types / lint | `npm run typecheck && npm run lint` | clean | this session |
| Contract | `npm run test:contract` | 18 passed | this session |
| Final review | whole-branch review | clean, 2 minors deferred | 2026-12-04 |
| QA | Playwright e2e + manual flow | 6 flows pass | this session |
| A11y | axe + keyboard pass | 0 serious | this session |
| Security | checklist + `npm audit --omit=dev` | 0 high/critical | this session |

## Rulings made during build
- Ruling: mark-paid returns 409 when already paid - contract lists 409 for conflicts - one status + test

## Risk and rollback
Flag `invoice_reminders` (default off). Rollback: flag off; migration is additive.

## Not in this PR
Custom schedules, tone presets (PRD Later).
```

The check record is the PR's receipt: a reviewer sees what was proven and how. Never fill it from memory or from an agent's report alone.

Every final message of a shipping-releases run ends with one line naming where the record is and the commit it covers: `Check record: <PR URL or file path> @ <short sha>`. A run that produces no record (canary, rollback, retro, or Gate C not yet passed) says why: `Check record: none (<reason>)`. A Stop hook (`hooks/contracts.mjs`) blocks once when the line is missing.

### 4. Version, changelog, release notes, docs

Details and examples: `references/versioning-and-notes.md`.

- **SemVer 2.0.0** for anything others depend on: MAJOR incompatible, MINOR backward-compatible feature, PATCH backward-compatible fix. With Conventional Commits 1.0.0: `feat` -> MINOR, `fix` -> PATCH, `BREAKING CHANGE:` footer or `!` -> MAJOR. Propose the bump at Gate C; never bump silently.
- **Changelog** in Keep a Changelog 1.1.0: newest first, `[Unreleased]` on top, groups Added / Changed / Deprecated / Removed / Fixed / Security, dates YYYY-MM-DD. For humans, not a commit dump. Never delete or regenerate past entries.
- **Release notes** (`node ../superskill/scripts/new.mjs release-notes "<version>"` -> `docs/superskill/releases/<version>.md`): what users can now do, how, breaking changes and migration, known issues. `launch-planning` and `content-and-social` reuse them.
- **Docs sweep:** for each new or changed public surface (endpoint, command, flag, config, screen), check reference, how-to and getting-started cover it. Flag gaps; do not mass-generate docs nobody asked for.

### 5-6. Merge and deploy (each needs the user's go)

1. Merge per the repo's strategy after CI is green **on the final commit**.
2. Deploy with the project's mechanism (CI workflow, platform CLI, auto-deploy on merge). **Wait for it to finish** and confirm the running version or commit - a merge is not a deploy, and HTTP 200 on the homepage is not health.
3. Prefer progressive exposure for risky changes: flag to internal users, then a percentage, then everyone; or canary / blue-green where infrastructure allows.
4. Migrations in the planned order: expand before code, contract after.

### 7. Canary - compare against a baseline

Capture a pre-deploy baseline, then check for minutes to hours after deploy (`references/deploy-canary-rollback.md`):

| Signal | Alert when |
|---|---|
| Key pages / endpoints | Fail to load or return errors |
| New console or server errors | Not present in the baseline |
| Latency | p95 clearly worse than baseline, e.g. more than 2x |
| Error rate / SLO burn | Above the threshold in `operations-sre` |
| Business events | The feature's core event or signup/checkout drops to zero or far below normal |

Alert on change vs baseline, not absolutes. Confirm across **two consecutive checks** before calling it - one blip is not an incident. On a confirmed critical signal, present options: investigate, keep watching, roll back.

### 8. Rollback

Decide the path **before** deploy and write it in the PR: flag off (fastest) -> redeploy the previous artifact -> revert commit(s) through a normal PR when the base branch is protected (never force-push shared history) -> data: forward-fix unless a tested down-migration or restore exists. A rollback is done only when the previous version is running and health checks pass. Record it for the retro.

### 9. Learn

- **Day 1:** canary report, error and support queue check, analytics events arriving.
- **Week 1-2:** success and guardrail metrics vs PRD targets (`product-metrics`); qualitative feedback.
- **Decide:** iterate, expand, hold, or roll back the bet. New items go to `prioritizing-work`.

### 10. Retro

Within a week of release (or each L milestone): `node ../superskill/scripts/new.mjs retro "<version>"` -> `docs/superskill/releases/<version>-retro.md`. Outcome, delivery facts, what worked / what hurt, shortcut debt, **at most three actions with owners and dates**. Guide and fact-gathering commands: `references/retro.md`.

## Worked example - good vs bad

User: "Looks done, ship it."

<Bad>
"All tests passed earlier and the review was clean, so I merged to main and tagged v2.0.0. Deploy should be going out now!"
Evidence from memory, merge and tag without a go for each, a major bump with no breaking change, "should be going out" instead of a confirmed running version, no baseline, no rollback line.
</Bad>

<Good>
"Running Gate C now. [runs the suite, types, build, contract tests, e2e, axe, audit]
Gate C - 15/16 passed with output in the record; 1 failed: p95 on the overdue list is 410 ms against a 300 ms budget - fix is an index, about an hour.
Proposed version 1.4.0 (minor: new feature, no breaking change). Rollback: flag invoice_reminders off.
Reply: go after the index fix | waive the perf item | hold."
Then, after the user's go: PR with the check record, merge after CI is green on the final commit, deploy, confirm the running commit, baseline-relative canary report.
</Good>

## Common rationalizations

| Excuse | Reality |
|---|---|
| "Tests passed earlier, ship it" | Earlier is not evidence. Re-run for the check record. |
| "The agent reported all green" | Reports are claims. Run the commands yourself. |
| "The PR body can just list commits" | The body carries the evidence, the rulings and the rollback. |
| "Merged = shipped" | Deployed, verified healthy against a baseline, and measured = shipped. |
| "Small fix, no rollback plan needed" | Small fixes break production too. One line costs nothing. |
| "Feels like a 2.0" | Versions follow compatibility, not feelings. |
| "Regenerate the changelog from git log" | Changelogs are for humans. Never clobber past entries. |
| "Latency spiked once, roll back now" | Confirm across two checks, then present options. |
| "The user already said ship it last week" | Go is per action: merge, deploy, publish each get their own. |
| "Retro later" | Later is never. Three actions, owners, dates, this week. |

## Red flags - STOP

- A check record row says "should pass", "passed earlier", or cites an agent report.
- You are about to merge, tag, deploy, publish or announce without a go for that action.
- A version bump that was not proposed at Gate C.
- No rollback line in the PR.
- Canary "looks fine" without a baseline.
- A retro with more than three actions, or actions without owners.

## Quick reference

| Artifact | Command / template |
|---|---|
| PR body | `../superskill/templates/pr-body.md` |
| Release notes | `node ../superskill/scripts/new.mjs release-notes "<version>"` |
| Retro | `node ../superskill/scripts/new.mjs retro "<version>"` |
| Test plan (L) | `node ../superskill/scripts/new.mjs test-plan "<slug>"` |
| Commit format | `type(scope): description` (Conventional Commits 1.0.0) |
| Version bump | feat -> minor, fix -> patch, breaking -> major (SemVer 2.0.0) |

## Integration

- **Before:** `orchestrating-agents` (final review, rulings list), `verification-before-completion`, `browser-qa`, `code-review`.
- **Alongside:** `git-workflow` (branches, merge), `operations-sre` (deploy strategies, SLOs, incidents), `security-hardening`, `launch-planning`.
- **After:** `product-metrics` (learn phase), `prioritizing-work` (next bets).
- **Assets:** `../superskill/templates/{pr-body,release-notes,retro,test-plan}.md`, `../superskill/scripts/new.mjs`.
- **References:** `references/gate-c.md`, `references/versioning-and-notes.md`, `references/deploy-canary-rollback.md`, `references/retro.md`.

---
Adapted from garrytan/gstack `ship`, `land-and-deploy`, `canary`, `document-release`, `retro` (MIT).
