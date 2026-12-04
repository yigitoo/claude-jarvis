# The fix loop, the breaker, and the final review

Part of `orchestrating-agents`. Read this before **every** fix round - the cap and the ledger lines must come from this file, not from memory.

## Before the loop

Two routes leave immediately:

- **Minor findings** -> ledger `WO-xxxx: minor (deferred): <one-liner>`. They go to the final review, never into the loop. A roll-up nobody reads is a silent discard, so the final reviewer gets the list.
- **Findings that conflict with the plan's text** ("the plan mandates X; the reviewer says X is wrong") -> yours to rule on now. Weigh the finding against the plan with the PRD as the binding authority, ledger `Ruling: ...`, then act. Do not dismiss it because the plan says so, and do not dispatch a fix contradicting the plan without a recorded ruling.

Everything else enters the loop.

## A round

One fix dispatch + one scoped re-review. **Cap: 5 rounds per work order.**

The cap and the escalation point match obra/superpowers `subagent-driven-development` (its 2026-07-15 fix-loop spec: three resumes, then two fresh dispatches on a more capable model). An earlier version of this pack used 3 with escalation at round 3; no run or measurement supported the change, so it was reverted. Change the number only with eval evidence, recorded per the repository's `ETHOS.md`.

**Rounds 1-3 - resume the original implementer.** Send the open findings verbatim, plus the covering test files to re-run. Its context is intact: it knows the task, the code and its own choices. If your harness cannot message a live subagent, dispatch a fresh one with the work order path, the report path and the findings - the report file is the persistent memory either way.

**Rounds 4-5 - fresh implementer, one model tier up**, with the work order path, the report path, the open findings, and: "A prior implementer attempted this task <N> times; you own it now. Read the report file for what was tried." A loop that survives three resumes usually means the implementer cannot see its own problem - fresh eyes and a capability bump in one move.

**Every round:** the implementer fixes, writes a failing test for each finding first where it is a behavior bug, re-runs the covering tests, appends a fix report (tests, command, output) to the same report file, and returns the short contract. Confirm the fix report has all three before re-review.

**Scoped re-review:** package `FIX_BASE..HEAD` where FIX_BASE is the head the previous review saw (`WO-xxxx-r<N>.diff`). Dispatch the reviewer with the findings list, work order, report and package, asking for each finding ADDRESSED / NOT ADDRESSED plus new breakage **in the fix diff only**. New Critical/Important breakage joins the open list; out-of-scope observations become deferred minors and never extend the loop.

**Ledger after each round:**

```
WO-0002: fix round 1/5 (1 addressed, 1 open - catch-all in job.ts:58; commits e4f5a6b..9c8d7e6)
```

Never fix findings yourself in the controller session.

## The breaker (still open after round 5)

Stop dispatching. Adjudicate each open finding yourself - you hold the plan and cross-task context the reviewer lacks. Every adjudication is a ledger entry; silent discards are forbidden.

| Situation | Action | Ledger |
|---|---|---|
| Reviewer wrong, or the point is contestable | Park it | `WO-0002: parked - <finding> - Ruling: <why the code stands>` |
| Real, but nothing downstream builds on it | Park it as real and deferred, with a follow-up | `WO-0002: parked - <finding> - Ruling: real, deferred to <follow-up> - <cost if wrong>` |
| Real and load-bearing (a later work order builds on it, or it reveals a plan defect) | Rule on the smallest change that unblocks dependents; carry the ruling into the next dispatch | `WO-0002: Ruling: <finding> - <decision and why> - <cost if wrong>` |
| Every path forward is a guess | Stop condition 4: ask the user | escalation table |

Adjudicate only at the cap. Adjudicating earlier to end a loop is pre-judging under another name.

## Final whole-branch review

1. Package: `MERGE_BASE=$(git merge-base main HEAD)`; write `log`, `diff --stat`, `diff -U10` for `MERGE_BASE..HEAD` to `.superskill/reviews/branch-r0.diff`.
2. Dispatch the `code-review` panel; its lead reader runs on the **most capable model**, `../superskill/prompts/reviewer.md` with `{{SCOPE}} = branch`, `{{WORK_ORDER_PATH}}` = the plan, the PRD, the package, Global Constraints, the plan's Review Focus verbatim, and every `minor (deferred)` and `parked` ledger line so it can triage which must be fixed before merge. Add the adversarial reader and, whenever a CLI is available, the second-model reader; merge with `../code-review/scripts/review-gate.mjs`.
3. Re-grade findings by effect on a real user. Critical and Important enter one fix wave; Minor goes to the final report under "Deferred minors".
4. **One** fix agent gets the complete list - not one fixer per finding (each would rebuild context and re-run suites).
5. Exactly one scoped re-review of the fix wave (`branch-r1.diff`). Residuals are adjudicated as in the breaker. There is no second fix wave; residual load-bearing findings go to the user at Gate C.

## Finish

Before handing to `shipping-releases`, collect every ledger line containing `Ruling:` - preflight rulings, parked findings, breaker adjudications, final-review rulings - into the report under **"Rulings I made"**, in order, each with its cost if wrong. Then every `minor (deferred)` line under **"Deferred minors"**. Both lists are exhaustive.
