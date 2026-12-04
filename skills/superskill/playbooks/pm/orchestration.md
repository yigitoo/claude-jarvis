# PM: Orchestration

Execute an approved plan: dispatch each work order to the right discipline, review every result independently, keep a ledger that survives context loss, and make rulings instead of stalling.

Adapted from superpowers `subagent-driven-development`, `executing-plans`, and `dispatching-parallel-agents` (MIT). See `NOTICE.md`.

## When to use

- After Gate B: contract frozen, work orders reviewed (`plan-review.md`).
- Any time the user says "go", "execute the plan", "build it".

## The Iron Laws

```
1. DO NOT TRUST THE REPORT. Every work order is reviewed against its acceptance criteria by someone who did not write it.
2. THE LEDGER IS THE MEMORY. Progress lives in .superskill/ledger.md and git, not in your context.
```

## Setup

1. Confirm you are on a feature branch or worktree, not main (`../engineering/git-workflow.md`). Never start implementation on main without the user's explicit consent.
2. Run `node <skill-dir>/scripts/init.mjs` if `.superskill/` does not exist.
3. **Check for an existing ledger** at `.superskill/ledger.md`. If it exists, you are resuming: trust the ledger and `git log` over your recollection; continue from the first WO not marked complete. Never re-dispatch a completed WO.
4. Otherwise create it from `../../templates/ledger.md` with the plan identity as the first line: `# Ledger - plan: <PRD path>`.
5. Run `node <skill-dir>/scripts/board.mjs` - fix missing dependencies or cycles before dispatching anything.
6. **Pre-flight conflict scan:** read the plan header and all WOs once; list any contradictions (two WOs producing the same file, an interface used but never produced, a WO conflicting with a global constraint). Resolve each with a ruling in the ledger.

## Execution modes

| Mode | Use when | How |
|---|---|---|
| **Subagent-driven** (default with an `Agent` tool) | M/L plans | Fresh implementer per WO, fresh reviewer per WO, final whole-branch review |
| **Inline** | No subagents, or tightly coupled tiny plans | You wear each hat in turn; same documents, same gates; one fresh reviewer at the end if possible |

Parallelism: run WOs in parallel only when they are independent (no shared files, no unmet `depends_on`) - typically FE vs BE vs MKT after contract freeze. Never run two implementers that touch the same files at once; use separate worktrees if you parallelize code WOs.

## The loop (per work order)

```
pick next ready WO (board.mjs ready list, highest priority first)
  -> record BASE = git rev-parse HEAD, set status: in_progress
  -> dispatch implementer (role prompt)
  -> handle report
  -> review (spec + quality)        -- fix loop if needed (max 3 rounds, then ruling)
  -> set status: done, append ledger line
repeat; then final review
```

### 1. Dispatch the implementer

Use the role prompt: `../../prompts/frontend-implementer.md`, `../../prompts/backend-implementer.md`, or `../../prompts/marketing-implementer.md` (or the installed `superskill-*` agents). The dispatch contains only:

1. One line on where this WO fits in the product.
2. The WO path: "read this first - it is your requirements".
3. Interfaces or rulings from earlier WOs that the WO cannot know.
4. Your resolution of any ambiguity you noticed.
5. The report path: `.superskill/reports/WO-xxxx.md`, and the report contract (status, files, evidence, follow-ups).

Do not paste the PRD, previous WO summaries, or session history. Hand files over by path. Implementers never dispatch their own subagents or reviewers. Choose the cheapest model that fits: mechanical WOs with exact interfaces -> fast model; multi-file integration -> standard; architecture or subtle concurrency -> most capable.

### 2. Handle the report

| Status | Action |
|---|---|
| **DONE** | Go to review. |
| **DONE_WITH_CONCERNS** | Read the concerns. If they touch acceptance criteria or safety, treat as a review finding; otherwise log as follow-ups. Then review. |
| **NEEDS_CONTEXT** | Answer from the PRD/contract, or make a ruling. Resume the same implementer with the answer. |
| **BLOCKED** | Find the cause: missing dependency (reorder), contract defect (change request), environment (fix it), plan defect (ruling or re-plan the WO). Never just retry the same dispatch. |

### 3. Review

Dispatch a fresh reviewer with `../../prompts/reviewer.md`, giving three paths: the WO, the report, and a review package (`git log --oneline BASE..HEAD`, `git diff --stat`, `git diff -U10 BASE..HEAD` written to `.superskill/reviews/WO-xxxx.diff`). Also pass the plan's global constraints verbatim.

The reviewer returns two verdicts - **spec compliance** (each acceptance criterion: met / not met / cannot verify) and **quality** (findings as Critical / Important / Minor) - per `../engineering/code-review.md`. Never accept a review missing either verdict. Never pre-judge findings for the reviewer ("don't flag X").

### 4. Fix loop

Triggers on any unmet criterion or Critical/Important finding. Resume the original implementer with the findings; then a scoped re-review of the fix diff only. **Cap: 3 rounds.** After the cap, decide: accept with a parked finding, re-plan the WO, or escalate to the user if it is one of the four stop conditions. Log the ruling.

### 5. Complete

Append to the ledger in the same step as the status change:

```
WO-0003: done (commits a1b2c3d..e4f5a6b, review clean)
WO-0004: done (commits ..., 1 Minor parked: see ruling R7)
```

## Rulings, not stalls

After the user approved the plan, ambiguities are yours to decide. Log each:

```
Ruling R7: invites expire after 7 days - PRD silent, industry norm, invite links are bearer tokens - cost if wrong: one config change + copy update
```

Stop and ask the user **only** for: (1) irreversible or destructive actions, (2) security-sensitive actions (secrets, permissions, auth changes beyond the plan), (3) side effects outside the workspace (push to shared branches, deploy, publish, spend money, send email), (4) a plan so broken that every path forward is a guess. Do not stop for "should I continue?" check-ins.

## Final review

When all WOs are done:

1. Dispatch one reviewer on the **most capable model** for the whole branch diff against the PRD: cross-WO consistency, integration, security, missing tests, contract drift.
2. One fix wave for its findings, then a scoped re-review.
3. Run `../engineering/qa.md` for user-facing flows and `../engineering/verification.md` for the full suite.
4. Hand over to `delivery.md` (Gate C).

## Status updates

Keep chat narration to one line between steps. When the user asks for status, or at milestones on L plans, write `../../templates/status-report.md`: done / in progress / blocked, rulings since last update, risks, next.

## Red flags

| Thought | Reality |
|---|---|
| "The agent said DONE, moving on" | Reports are claims. Review the diff against the criteria. |
| "I'll fix it myself, faster than dispatching" | It pollutes your context and skips review. Resume the implementer. |
| "Paste everything so they have context" | Context bloat. WO path + interfaces + report path. |
| "One more fix round will converge" | Past 3 rounds the problem is structural. Rule and route. |
| "Should I check with the user before WO-5?" | Not unless it is a stop condition. Keep executing. |
| "I remember which WOs are done" | After compaction you won't. Read the ledger and git log. |
| "Run all implementers in parallel to save time" | Only independent WOs, never on the same files. |

## Outputs

- All WOs `done`, ledger complete with rulings, review records, a branch ready for Gate C.

## Links

- [planning.md](planning.md), [plan-review.md](plan-review.md), [delivery.md](delivery.md)
- [../engineering/code-review.md](../engineering/code-review.md), [../engineering/verification.md](../engineering/verification.md), [../engineering/qa.md](../engineering/qa.md), [../engineering/git-workflow.md](../engineering/git-workflow.md)
- Prompts: [../../prompts/reviewer.md](../../prompts/reviewer.md), Templates: [../../templates/ledger.md](../../templates/ledger.md), [../../templates/report.md](../../templates/report.md), [../../templates/status-report.md](../../templates/status-report.md)
