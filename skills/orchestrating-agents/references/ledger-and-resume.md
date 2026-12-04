# Ledger, pre-flight scan, and resuming

Part of `orchestrating-agents` (Setup). The ledger at `.superskill/ledger.md` is the only memory that survives compaction. Controllers without one have re-dispatched entire completed sequences - the most expensive failure there is.

## Ledger rules

- Created with `node ../superskill/scripts/new.mjs ledger "<feature>"` from `../superskill/templates/ledger.md`. Git-ignored (`.superskill/`).
- The header names the plan: `plan: docs/superskill/prd/<slug>.plan.md`.
- Update it **in the same message** as the action it records: dispatch, report, verdict, fix round, ruling, completion. Bookkeeping rides along with work; never batch it "after a few tasks".
- Commits named in the ledger exist in git even when your context forgot them. After compaction, trust the ledger and `git log` over recollection.
- `git clean -fdx` destroys `.superskill/`. If that happens, rebuild from `git log` and work-order front matter, and say so in the ledger.
- Keep the **Current focus / Next action** lines current; they are what a resumed session reads first.

## Resuming from an existing ledger

1. Read the ledger top to bottom.
2. **Whose ledger is it?** If its `plan:` names your plan: every `WO-xxxx: complete` line is done - do not re-dispatch it. Resume at the first work order without a complete line. A work order whose last line is a fix round is mid-loop: resume at the next round. If it names a different plan: leave those entries alone and start a new section (or ledger) for yours.
3. Re-read the plan and contract from disk, not from memory.
4. `node ../superskill/scripts/board.mjs` - compare statuses with the ledger. Disagreement (front matter says `in_progress`, ledger has no dispatch line): check the branch and diff before trusting either.
5. `git log --oneline <base>..HEAD` - confirm the commits the ledger names.
6. Write `Resumed <date> - next: <action>` and continue. Do not re-run completed reviews.

## Pre-flight scan (before dispatching the first work order)

The output is a table, not a verdict. Writing "scan clean" without rows means you did not run it.

**One row per pair of work orders that share a file or interface:**

| Producer | Consumer | Produces | Consumes | Finding |
|---|---|---|---|---|
| WO-0001 | WO-0002 | `dueReminder({dueDate, today, remindersSent})` | `dueReminder(invoice, today)` | **Mismatch** |
| WO-0003 | WO-0004 | `POST /invoices/{id}/mark-paid` 200/409 | same | ok |

**One row per work order checking it agrees with itself:**

| WO | Tests vs code | Files created vs later touched | Finding |
|---|---|---|---|
| WO-0002 | test expects `skippedReason: "no_email"`; code step returns `"missing_email"` | ok | **Mismatch** |

Rule on every finding before execution, against the PRD:

```
Ruling: WO-0002 calls dueReminder with the object form from WO-0001 - WO-0001 is the producer and already reviewed - one call site to change
Ruling: skip reason is "no_email" (test wins; matches contract enum) - one string
```

Write the table and rulings to the ledger. Also check for: tasks that contradict Global Constraints; anything the plan mandates that the review rubric treats as a defect (a test that asserts nothing, duplicated logic blocks) - rule on those too.

## A healthy ledger excerpt

```
plan: docs/superskill/prd/invoice-reminders.plan.md
Gate A: approved 2026-12-04 | Gate B: approved 2026-12-04
Pre-flight: 2 rows, 2 mismatches, 2 rulings (R1, R2)
WO-0001: dispatched (base 1a2b3c4, model cheapest, agent a-17)
WO-0001: report DONE
WO-0001: review r0 - spec PASS, quality PASS (1 Minor)
WO-0001: minor (deferred): schedule.ts lacks a doc comment on catch-up rule
WO-0001: complete (commits 1a2b3c4..5d6e7f8, review clean)
WO-0002: dispatched (base 5d6e7f8, model standard, agent a-18)
WO-0003: dispatched (base 5d6e7f8, model cheapest, agent a-19, lane BE-2, worktree ../wt-wo3)
Current focus: WO-0002 in review | Next action: read verdict .superskill/reports/WO-0002.review.md
```

## Hand-off between executors

The same ledger format serves a subagent controller, an inline executor (you wearing every hat), a later Jarvis follow-up task, or another assistant. Whoever picks it up follows "Resuming" above. That is why every decision lives in the ledger, not in chat.
