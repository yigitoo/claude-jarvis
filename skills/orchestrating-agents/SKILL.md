---
name: orchestrating-agents
description: Use when executing an approved plan or work orders - "build it", "execute the plan", "implement WO-0004", resuming after compaction or in a new session - or when 2+ independent tasks (failing test files, separate subsystems, FE/BE/marketing lanes) could run in parallel.
---

# Orchestrating Agents

## Overview

The PM is the **controller**. It dispatches a fresh agent per work order, reviews every result independently, loops fixes to a cap, keeps a ledger that survives context loss, and makes logged rulings instead of stalling. Between Gate B and Gate C the user is asked nothing unless one of four stop conditions hits.

**Core principle:** fresh context per task, independent review per diff, the ledger as memory. Agents' reports are claims; diffs and test output are evidence.

**Why subagents:** you construct exactly the context each worker needs - the work order, the interfaces it touches, the constraints - and nothing else. Workers stay focused, and your own context stays free for coordination.

**Narration:** between tool calls, at most one short line. The ledger and tool results carry the record.

Phase 5 (Build) and the run-up to Phase 6 (Verify) of the superskill pipeline.

## When to use

- After **Gate B** (plan reviewed, contract frozen, user approved), for any execution of work orders.
- Resuming: a new session, after compaction, or a Jarvis follow-up task (`jarvis-mode`).
- Ad hoc fan-out: 2+ independent problems - e.g. three test files failing for different reasons - with no shared state. See "Parallel dispatch".

```
Approved plan?  -- no -->  writing-plans / product-intake first
     | yes
Subagent tool available?  -- no -->  "Without subagents" section (same loop, you wear each hat)
     | yes
Tasks independent (disjoint files)?  -- yes --> parallel lanes allowed
     | no                                          (one implementer per lane)
Sequential dispatch, one work order at a time
```

**Do not use** to make design decisions the plan should have made - send those back to `writing-plans` with a ruling if small, to the user if they change scope.

## The Iron Law

```
DO NOT TRUST THE REPORT. EVERY WORK ORDER GETS AN INDEPENDENT REVIEW OF ITS DIFF -
SPEC COMPLIANCE, THEN QUALITY - BEFORE IT COUNTS AS DONE.
The ledger, not your memory, is the record of what is done.
```

## Who does the work

| Role | Agent (if installed) | Fallback |
|---|---|---|
| Frontend | `superskill-frontend` | general-purpose agent + `../superskill/prompts/frontend-implementer.md` |
| Backend | `superskill-backend` | general-purpose agent + `../superskill/prompts/backend-implementer.md` |
| Marketing | `superskill-marketing` | general-purpose agent + `../superskill/prompts/marketing-implementer.md` |
| Review | `superskill-reviewer` | general-purpose agent + `../superskill/prompts/reviewer.md` |

Always fill every `{{placeholder}}` of the role prompt; never send a bare "do WO-0004".

## Model selection

Use the least capable model that will succeed; **always set the model explicitly** - an omitted model inherits the session's, usually the most expensive. The `superskill-*` role agents set no model in their frontmatter for this reason: pass one on every dispatch.

| Task signal | Tier |
|---|---|
| 1-2 files, work order contains the complete code (transcription + tests) | cheapest |
| Single-file mechanical fix from a review | cheapest |
| Multi-file integration, prose-specified behavior, pattern matching across the codebase | standard |
| Design judgment, broad codebase understanding, subtle concurrency, security | most capable |
| Per-work-order review | standard floor; most capable for risky diffs (auth, money, migrations, concurrency) |
| Scoped re-review of a small fix | cheap to standard |
| Fix-loop rounds 4-5 (escalation) | one tier above the implementer that got stuck |
| Final whole-branch review | most capable |

Turn count beats token price: the cheapest models often take 2-3x the turns on multi-step work. Standard is the floor for reviewers and for implementers working from prose.

## Setup (once per plan)

Create a todo per item.

- [ ] Work on a feature branch or worktree; never on main without the user's consent (`git-workflow`).
- [ ] Open `.superskill/ledger.md` (from `node ../superskill/scripts/new.mjs ledger "<feature>"`; shape in `../superskill/templates/ledger.md`). **If it has entries, read `references/ledger-and-resume.md` first.**
- [ ] The ledger names its plan (`plan: docs/superskill/prd/<slug>.plan.md`) so a resumed session knows whose progress it reads.
- [ ] Read the plan, Global Constraints and the PRD once. The PRD is the binding authority; the plan is its argument.
- [ ] **Pre-flight scan** (`references/ledger-and-resume.md`): a row per pair of work orders sharing a file or interface, a row per work order checking its tests against its code; rule on every conflict before the first dispatch.
- [ ] `node ../superskill/scripts/board.mjs` - no cycles; take the ready set.
- [ ] A todo per work order.

## The loop (per work order)

### 1. Dispatch the implementer

- Record **BASE** = `git rev-parse HEAD` before dispatching. Never use `HEAD~1` later - it truncates multi-commit work.
- The dispatch carries exactly: one line on where this fits; the **work order path** ("read this first - it is your requirements; use its exact values verbatim"); interfaces and rulings from earlier work orders it cannot know; your resolution of any ambiguity you spotted; the Global Constraints; the report path `.superskill/reports/WO-xxxx.md`; the reporting contract (return only status, commits, one-line test summary, concerns, report path).
- Do **not** paste the plan, the PRD, or summaries of prior work orders. Everything you paste stays in your context for the rest of the session. Hand artifacts over as files.
- **Implementers never spawn subagents** - not helpers, never a reviewer. A worker-spawned review is a duplicate seat and counts for nothing.
- Set the work order's status to `in_progress`. Record the implementer's agent id (fix rounds resume it).

Template and a full example dispatch: `references/dispatch-and-review.md`.

### 2. Handle the report

| Status | Controller action |
|---|---|
| **DONE** | Build the review package, dispatch the reviewer |
| **DONE_WITH_CONCERNS** | Read the concerns. Correctness or scope doubts -> resolve before review. Observations ("file is getting large") -> ledger note, proceed to review |
| **NEEDS_CONTEXT** | Supply the information (or rule on it), resume the same implementer |
| **BLOCKED** | Change something: more context (same model); harder than planned (more capable model); too large (split the work order, update the board); plan is wrong (rule on the correction, ledger it, re-dispatch carrying the ruling). Never retry unchanged |

Answer an implementer's questions fully before it builds; do not rush it.

### 3. Review - spec compliance, then quality

- **Review package:** one file per review, so the diff never enters your context:
  ```bash
  { git log --oneline BASE..HEAD; git diff --stat BASE..HEAD; git diff -U10 BASE..HEAD; } \
    > .superskill/reviews/WO-0004-r0.diff
  ```
- Dispatch the review panel from `code-review` (size by changed lines; readers are leaf agents, you run the panel) with `../superskill/prompts/reviewer.md`: work order path, report path, package path, Global Constraints verbatim, each reader's lenses and findings path. Merge with `../code-review/scripts/review-gate.mjs`; the merged report carries the `Second model:` line. Set status `in_review`.
- Two verdicts, both required: **Spec compliance** (everything asked, nothing extra, every acceptance criterion actually tested) and **Quality** (correct, clean, tests exercise real behavior, follows patterns - `code-review` checklist). Findings are Critical / Important / Minor.
- Never pre-judge findings in the dispatch. If you are writing "do not flag X", "at most Minor" or "the plan chose", stop.
- Do not ask the reviewer to re-run suites the implementer already ran; it may run one focused test for a specific doubt.
- Never accept a review missing either verdict. Implementer self-review never replaces it.
- "Cannot verify from diff" items (requirements living in unchanged code or across work orders): resolve each yourself - you hold the cross-task context. A confirmed gap enters the fix loop.

### 4. Fix loop - cap 5 rounds

Triggers: spec not met, any Critical or Important finding, a confirmed cannot-verify gap. Minor findings go to the ledger (`WO-0004: minor (deferred): <one-liner>`) and to the final review - never into the loop. Read `references/fix-loop.md` before **every** round; it holds the cap, the breaker and the ledger lines, and your memory of it does not survive compaction.

Never fix findings yourself in the controller: it pollutes coordination and skips review.

### 5. Complete

Ledger: `WO-0004: complete (commits a1b2c3d..e4f5a6b, review clean)` or `(..., 2 parked)`. Front matter `status: done`. Run `board.mjs`; take the next ready work order. Never start a dependent while its producer has open Critical/Important findings that are neither fixed nor parked with a ruling.

## Continuous execution and rulings

Do not pause between work orders. "Should I continue?" and progress summaries spend the user's time; they approved the plan. Ambiguities, conflicts, plan defects - decide them, with the PRD as the binding authority:

```
Ruling: <what you decided> - <why> - <cost if wrong>
Ruling: mark-paid returns 409 (not 400) when already paid - contract lists 409 for state conflicts; PRD silent - one status code + one test to change
```

**Only four things stop you** (then ask the user, or in Jarvis mode request an approval or end with NEEDS_CONTEXT):

1. An irreversible or destructive action (dropping data, deleting resources, force-pushing shared history).
2. A security-sensitive action (credentials, permissions, auth changes beyond the plan, exposing data).
3. A side effect outside the workspace that norms say you ask about first (merge, push to a shared branch, deploy, publish, send, spend money).
4. A plan so broken that every path forward is a guess.

## Parallel dispatch

Within a lane: one implementer at a time. Across lanes (FE vs BE vs MKT after contract freeze, or independent bug domains) you may dispatch in parallel **only if** their files are disjoint - preferably each in its own git worktree. Issue the parallel dispatches in the same message. Review each lane's result separately, then integrate and run the full suite before the integration work order. Same-file work in parallel always conflicts; sequence it. Patterns and prompt shape: `references/parallel-dispatch.md`.

While children run, keep doing local work (ledger, packaging the next review). When idle, wait in bounded stretches and reconcile: list running children and chase any that finished without reporting.

## Final whole-branch review

When every work order is complete, read `references/fix-loop.md` (final section) and:

1. Package the whole branch (`git merge-base main HEAD`..HEAD) into one file.
2. Dispatch the `code-review` panel in branch scope: the lead reader on the **most capable** model with `../superskill/prompts/reviewer.md`, the ledger's deferred-minor and parked lines to triage and the plan's Review Focus verbatim; the specialist lenses that apply (security, data, performance, UX/a11y); the adversarial reader; and a second-model reader whenever a CLI is available. Merge with `review-gate.mjs`.
3. Findings -> **one** fix agent with the complete list (not one per finding), then one scoped re-review. Residuals are adjudicated as in the breaker. No second fix wave.
4. Full verification (`verification-before-completion`) and QA (`browser-qa`) as the plan requires.
5. Report, then go to Gate C. **REQUIRED SUB-SKILL:** `shipping-releases` - invoke it next, and no other skill. The report contains **"Rulings I made"**: every `Ruling:` line from the ledger, in order, each with its cost if wrong. A ruling that never reaches the user was a decision made in secret.

## Without subagents

Same loop, you wear each hat: implement the work order as the role (TDD, the role prompt's discipline section), commit, then switch to reviewer - write the review package and review it against `../superskill/prompts/reviewer.md` as a separate, explicit pass with fresh eyes, writing both verdicts to `.superskill/reviews/WO-xxxx.md`. Ledger, fix cap, rulings and the final review still apply. Say in the final report that reviews were self-reviews; the user decides whether that is enough before merge.

## Status reporting

When the user asks, or at milestones on L work: `node ../superskill/scripts/new.mjs status "<feature>"` (`../superskill/templates/status-report.md`) - done / in progress / blocked, board snapshot, rulings since last report, risks. Never interrupt execution to send one unasked.

## Common rationalizations

| Excuse | Reality |
|---|---|
| "The agent said DONE and tests pass, next" | Reports are claims. Review the diff. |
| "I'll fix this small finding myself" | Controller fixes skip review and pollute context. Resume the implementer. |
| "One more round will converge" | Past the cap the failure is structural. Adjudicate and route. |
| "I remember WO-0003 is done" | After compaction, trust the ledger and `git log`, not memory. |
| "Let me paste all prior context so it understands" | Dispatch the task, interfaces and constraints. Nothing else. |
| "Both lanes touch routes.ts but it'll be fine" | It will not. Sequence or split. |
| "Better ask the user about this ambiguity" | Rule, log, continue - unless it is one of the four stops. |
| "This finding is obviously wrong, drop it" | Silent discards are forbidden. Park with a ruling at the cap. |
| "Model choice doesn't matter much" | An omitted model is the most expensive one. Choose per task. |
| "The implementer spawned its own reviewer - extra assurance" | A duplicate seat on the same diff. Flag it as a defect. |

## Red flags - STOP

- You are about to dispatch with `HEAD~1` as the base.
- A dispatch prompt contains the plan, the PRD, or "state after WO-1..3".
- You are editing product code in the controller context.
- A work order was marked done without both review verdicts.
- A ledger line is missing for a dispatch, verdict, fix round or ruling you just made.
- Two in-flight implementers share a file.
- You are typing "Should I continue?".

## Quick reference

| Event | Ledger line |
|---|---|
| Dispatch | `WO-0004: dispatched (base a1b2c3d, model standard, agent <id>)` |
| Report | `WO-0004: report DONE_WITH_CONCERNS - <one line>` |
| Review | `WO-0004: review r0 - spec FAIL (1), quality 1 Important, 2 Minor` |
| Fix round | `WO-0004: fix round 1/5 (1 addressed, 0 open; commits e4f5a6b..9c8d7e6)` |
| Minor | `WO-0004: minor (deferred): <one-liner>` |
| Parked | `WO-0004: parked - <finding> - Ruling: <why the code stands>` |
| Ruling | `Ruling: <what> - <why> - <cost if wrong>` |
| Complete | `WO-0004: complete (commits a1b2c3d..9c8d7e6, review clean)` |

## Integration

- **Before:** `writing-plans`, `plan-review` (Gate B).
- **During:** implementers follow `test-driven-development`, `systematic-debugging`, `clean-code`; reviewers follow `code-review`; verification by `verification-before-completion`; branches by `git-workflow`.
- **After:** `shipping-releases` (Gate C).
- **Assets:** `../superskill/prompts/{frontend,backend,marketing}-implementer.md`, `../superskill/prompts/reviewer.md`, `../superskill/templates/{ledger,report,status-report}.md`, `../superskill/scripts/{new,board}.mjs`.
- **References:** `references/dispatch-and-review.md`, `references/fix-loop.md`, `references/ledger-and-resume.md`, `references/parallel-dispatch.md`.

---
Adapted from obra/superpowers `subagent-driven-development`, `dispatching-parallel-agents` and `executing-plans` (MIT).
