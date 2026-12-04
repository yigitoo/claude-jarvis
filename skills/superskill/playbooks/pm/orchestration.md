# Orchestration - the PM runs the work orders

Phase 5 (Build) and the run-up to Phase 6 (Verify). The PM is the controller: it dispatches a fresh agent per work order, reviews every result independently, loops fixes to a cap, keeps a ledger that survives context loss, and makes logged rulings instead of stalling. The user is not asked anything between Gate B and Gate C unless one of four stop conditions hits.

## Purpose / When to use

- After **Gate B** (plan reviewed, contract frozen, user approved).
- Any time you execute work orders, including resuming after compaction or a new session.
- Without a subagent tool: same loop, you wear each hat in turn (implement as the role, then review as the reviewer with fresh eyes on the diff). Ledger, reviews and rulings still apply.

## Iron Law

```
DO NOT TRUST THE REPORT. EVERY WORK ORDER GETS AN INDEPENDENT REVIEW OF ITS DIFF
(SPEC COMPLIANCE, THEN QUALITY) BEFORE IT COUNTS AS DONE.
The ledger, not your memory, is the record of what is done.
```

## Who does the work

| Role | Agent (if installed) | Fallback |
|---|---|---|
| Frontend | `superskill-frontend` | general-purpose agent + `prompts/frontend-implementer.md` |
| Backend | `superskill-backend` | general-purpose agent + `prompts/backend-implementer.md` |
| Marketing | `superskill-marketing` | general-purpose agent + `prompts/marketing-implementer.md` |
| Review | `superskill-reviewer` | general-purpose agent + `prompts/reviewer.md` |

Agents live in `agents/superskill-*.md` (plugin install or copied into `.claude/agents/`). Always fill the role prompt's placeholders; never send a bare "do WO-0004".

## Setup (once per plan)

1. Work on a feature branch or worktree, never directly on main without the user's consent (`playbooks/engineering/git-workflow.md`).
2. Open the ledger `.superskill/ledger.md` (git-ignored; created by `scripts/init.mjs`, fuller shape in `templates/ledger.md`). **If it has entries, read it first**: if its header names this plan, every `WO-xxxx: complete` line is done - do not re-dispatch it; resume at the first incomplete work order, or mid-fix-loop at the next round. If it names a different plan, leave those entries and start a new section for yours.
3. Make the ledger name its plan up front (`plan: docs/superskill/prd/<slug>.plan.md` in the header or Plan table), so a resumed session knows whose progress it is reading.
4. Read the plan, Global Constraints and the PRD once. The PRD is the binding authority; the plan argues from it.
5. **Pre-flight scan**: for every pair of work orders that share a file or interface, check producer vs consumer agree; for every work order, check its tests match its stated code. Write the table to the ledger and rule on every conflict before the first dispatch.
6. `node <skill-dir>/scripts/board.mjs` - confirm no cycles; take the ready set.

## The loop (per work order)

### 1. Dispatch the implementer

- Record BASE: `git rev-parse HEAD` (or per-worktree HEAD). Never use `HEAD~1` later - multi-commit work orders get truncated.
- The dispatch carries: one line on where this fits; the **work order path** ("read this first - it is your requirements; use its exact values verbatim"); interfaces and decisions from earlier work orders it cannot know; your resolution of any ambiguity you noticed; the Global Constraints; the report path `.superskill/reports/WO-xxxx.md` (`node <skill-dir>/scripts/new.mjs report "<title>" --id WO-xxxx`); the reporting contract.
- Do **not** paste the plan, the PRD, or summaries of prior work orders. A fresh agent needs its task, the interfaces it touches, and the constraints. Hand artifacts over as files.
- Pick the model by difficulty: mechanical 1-2 file work with complete specs -> fast/cheap model; multi-file integration -> standard; design judgment -> most capable. Always set the model explicitly.
- **Implementers do not spawn subagents** - not helpers, and never a reviewer. Review comes from the PM after the report. A worker-spawned review is a duplicate seat and counts for nothing.

### 2. Handle the report

The implementer writes the full report to its file and returns only: status, commits, one-line test summary, concerns, report path.

| Status | PM action |
|---|---|
| **DONE** | Build the review package and dispatch the reviewer |
| **DONE_WITH_CONCERNS** | Read the concerns. Correctness or scope doubts -> resolve before review. Observations ("file is getting large") -> note in ledger, proceed to review |
| **NEEDS_CONTEXT** | Supply the missing information (or rule on it) and resume the same implementer |
| **BLOCKED** | Change something: more context (same model); harder than planned (more capable model); too large (split the work order, update board); plan is wrong (rule on the correction, ledger it, re-dispatch carrying the ruling). Never retry unchanged |

Answer an implementer's questions fully before it starts building; do not rush it.

### 3. Review - spec compliance, then quality

- **Review package**: write `git log --oneline BASE..HEAD`, `git diff --stat BASE..HEAD` and `git diff -U10 BASE..HEAD` into one file under `.superskill/reviews/WO-xxxx-r0.diff`. The reviewer reads that file; the diff never enters your context.
- Dispatch the reviewer with `prompts/reviewer.md`: work order path, report path, review package path, Global Constraints verbatim.
- The reviewer returns two verdicts: **Spec compliance** (everything required, nothing extra, acceptance criteria actually tested) and **Quality** (correct, clean, tested behavior not mocks, follows patterns, plus the discipline checklist from `playbooks/engineering/code-review.md`). Findings are Critical / Important / Minor.
- The reviewer treats the report as unverified claims, judges rationales ("kept simple per YAGNI") on the code's merits, does not re-run suites the implementer already ran unless a specific doubt needs one focused test, and does not spawn its own reviewers.
- Do not pre-judge findings in the dispatch. If you are writing "do not flag X" or "at most Minor", stop.
- Never accept a review missing either verdict. Implementer self-review never replaces it.

### 4. Fix loop (cap: 3 rounds)

Triggers: spec not met, any Critical or Important finding. Minor findings go to the ledger as `WO-xxxx: minor (deferred): <one-liner>` and to the final review - they never enter the loop.

- **Rounds 1-2**: resume the original implementer with the findings verbatim. It fixes, re-runs the covering tests, appends a fix report (tests, command, output) to the same report file.
- **Round 3**: fresh implementer on a more capable model: "A prior implementer attempted this N times; you own it now. Read the report file for what was tried."
- Every round ends with a **scoped re-review** of the fix diff only (FIX_BASE = head the previous review saw): each finding ADDRESSED / NOT ADDRESSED, plus new breakage in the fix diff. Out-of-scope observations become deferred minors.
- Ledger after each round: `WO-xxxx: fix round R/3 (X addressed, Y open - <one-liners>; commits a1b2c3d..e4f5a6b)`.
- Never fix findings yourself in the controller context: it pollutes coordination and skips review.

**Breaker** (still open after round 3) - adjudicate each finding, every one a ledger entry:

- Reviewer wrong or contestable -> `WO-xxxx: parked - <finding> - Ruling: <why the code stands>`.
- Real, nothing builds on it -> park with "real, deferred" ruling and a follow-up.
- Real and load-bearing -> rule on the smallest change that unblocks dependents, ledger it, carry it into the next dispatch. Stop only if every path forward is a guess.

### 5. Complete

Ledger: `WO-xxxx: complete (commits a1b2c3d..e4f5a6b, review clean)` or `(..., K parked)`. Update the work order front matter status, run `board.mjs`, take the next ready work order. Never start a dependent while its producer has open Critical/Important findings that are neither fixed nor parked with a ruling.

## Parallel lanes

Within a lane, one implementer at a time. Across lanes (FE vs BE vs MKT after contract freeze) you may dispatch in parallel **only if** their files are disjoint - preferably each in its own git worktree. Issue the parallel dispatches in the same message. When lanes return, review each separately, then integrate and run the full suite before the integration work order. Same-file work in parallel always conflicts; sequence it.

## Continuous execution and rulings

Do not pause between work orders to check in. "Should I continue?" and progress summaries waste the user's time - they approved the plan; execute it. Narrate at most one short line between tool calls; the ledger carries the record.

Ambiguities, conflicts, plan defects - decide them. Record each:

```
Ruling: <what you decided> - <why> - <cost if wrong>
Ruling: send endpoint returns 422 (not 400) for missing client email - contract lists 422 for validation; PRD silent - one status code + test to change
```

**Only four things stop you** (then ask the user):

1. An irreversible or destructive action (dropping data, deleting resources, force-pushing shared history).
2. A security-sensitive action (credentials, permissions, auth changes beyond the plan, exposing data).
3. A side effect outside the workspace that norms say you ask about first (merge, push to a shared branch, deploy, publish, send, spend money).
4. A plan so broken that every path forward is a guess.

## Final whole-branch review

When every work order is complete:

1. Package the whole branch (`git merge-base main HEAD`..HEAD) into one file.
2. Dispatch one reviewer on the most capable model with `prompts/reviewer.md` in whole-branch mode, plus the ledger's deferred-minor and parked lines to triage, and the specialist lenses from `playbooks/engineering/code-review.md` (security, data/migrations, performance, UX/a11y) that apply.
3. Findings -> dispatch **one** fix agent with the complete list (not one per finding), then one scoped re-review. Residuals are adjudicated as in the breaker. No second fix wave.
4. Run full verification (`playbooks/engineering/verification.md`) and QA (`playbooks/engineering/qa.md`) as the plan requires.
5. Report to the user, then go to Gate C (`playbooks/pm/delivery.md`). The report includes **"Rulings I made"**: every `Ruling:` line from the ledger, in order, each with its cost if wrong. A ruling that never reaches the user was a decision made in secret.

## Status reporting

When the user asks, or at milestones on L work, write a status report (`templates/status-report.md`): done / in progress / blocked, board snapshot, rulings since last report, risks. Do not interrupt execution to send one unasked.

## Red flags

| Thought | Reality |
|---|---|
| "The agent said DONE, tests pass, next" | Agent reports are claims. Review the diff. |
| "I'll fix this small finding myself" | Controller fixes skip review and pollute context. Resume the implementer. |
| "One more round will converge" | Past the cap the failure is structural. Adjudicate and route. |
| "I remember WO-0003 is done" | After compaction, trust the ledger and `git log`, not memory. |
| "Let me paste all prior context so it understands" | Dispatch the task, interfaces and constraints. Nothing else. |
| "Both lanes touch routes.ts but it'll be fine" | It will not. Sequence or split. |
| "Better ask the user about this ambiguity" | Rule, log, continue - unless it is one of the four stop conditions. |
| "This finding is obviously wrong, drop it" | Silent discards are forbidden. Park with a ruling at the cap. |

## Outputs

- Code, tests and artifacts per work order; updated work-order statuses
- `.superskill/ledger.md` with completions, fix rounds, parked findings, rulings
- `.superskill/reports/`, `.superskill/reviews/` (scratch)
- Final review verdict and the "Rulings I made" list, handed to Gate C

## Related

- `playbooks/pm/planning.md`, `playbooks/pm/plan-review.md` - inputs
- `playbooks/pm/delivery.md` - Gate C and release
- `playbooks/engineering/code-review.md`, `playbooks/engineering/verification.md`, `playbooks/engineering/git-workflow.md`
- `prompts/frontend-implementer.md`, `prompts/backend-implementer.md`, `prompts/marketing-implementer.md`, `prompts/reviewer.md`
- `templates/ledger.md`, `templates/report.md`, `templates/status-report.md`, `scripts/board.mjs`

---
Adapted from obra/superpowers `subagent-driven-development` and `dispatching-parallel-agents` (MIT).
