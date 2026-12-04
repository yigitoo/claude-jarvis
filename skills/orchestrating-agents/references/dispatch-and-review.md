# Dispatch and review - prompts, packages, examples

Part of `orchestrating-agents` (loop steps 1-3).

## The dispatch, composed

Fill the role prompt (`../superskill/prompts/backend-implementer.md` etc.) - its placeholders already cover the work order, PRD section, contract, ADRs, workdir, branch, base, report path, context and constraints. Your job is to fill `{{CONTEXT}}` and `{{GLOBAL_CONSTRAINTS}}` well and leave everything else as paths.

`{{CONTEXT}}` - 3 to 10 lines, only what the work order cannot know:

```
WO-0002 of 5 in invoice reminders. It consumes dueReminder() from WO-0001
(src/reminders/schedule.ts, merged at a1b2c3d - read its Produces block, not its code).
Ruling R2: the job converts dates to the freelancer's time zone using users.time_zone
(IANA name); default "UTC" when null.
Ambiguity I resolved: "record the reminder" means insert into reminders before sending;
the unique (invoice_id, reminder_no) constraint is the idempotency mechanism.
Stack: Node 22, TS 5, Kysely, Vitest (detect-stack output).
Do not dispatch subagents. Return only: status, commits, one-line test summary, concerns, report path.
```

`{{GLOBAL_CONSTRAINTS}}` - copied verbatim from the plan header, never paraphrased.

### Bad dispatch

```
Please implement the reminder job. Here is the whole plan: <3,000 lines>. Here is what
happened so far: WO-0001 was done by an agent who first tried X, then... Make sure it's
good quality and handle all edge cases. Feel free to use helpers or a reviewer.
```

Pasted plan and history (your context pays for it forever), "handle all edge cases" decides nothing, and it invites the worker to spawn a reviewer.

## Reports

The implementer writes the full report to `.superskill/reports/WO-xxxx.md` (`../superskill/templates/report.md`) and returns only:

```
Status: DONE_WITH_CONCERNS
Commits: a1b2c3d..e4f5a6b (3)
Tests: npx vitest run -> 41 passed, 0 failed
Concerns: reminders table has no index on invoice_id; added one in the migration - please confirm it is in scope.
Report: .superskill/reports/WO-0002.md
```

Read the concerns; read the report file only when the concerns or the review need it.

## Review package

Always from the recorded BASE, never `HEAD~1`:

```bash
BASE=a1b2c3d; HEAD=$(git rev-parse HEAD); OUT=.superskill/reviews/WO-0002-r0.diff
{ echo "# WO-0002 review package $BASE..$HEAD"; git log --oneline $BASE..$HEAD;
  echo; git diff --stat $BASE..$HEAD; echo; git diff -U10 $BASE..$HEAD; } > "$OUT"
```

Name packages `WO-xxxx-r<round>.diff` so fix rounds stay distinct. `.superskill/` is git-ignored scratch.

## Reviewer dispatch

You run the panel from `code-review` (under 50 changed lines: one reader plus an adversarial reader; 50 or more: at least two fresh readers by scope, an adversarial reader, and a second-model reader whenever a Codex, Gemini or OpenCode CLI works). One dispatch per reader, in the same message, each with `../superskill/prompts/reviewer.md` and `{{SCOPE}} = work-order`, the work order path, PRD section, contract, report path, BASE/HEAD, `{{DIFF_FILE}}` = the package, Global Constraints verbatim, its own lenses (`correctness, tests, api-contract` by default; `security`, `data`, `performance`, `a11y` when the diff touches them; `adversarial` for the adversarial reader), `{{FINDINGS_PATH}} = .superskill/reviews/WO-xxxx-<lens>.jsonl` and `{{VERDICT_PATH}} = .superskill/reports/WO-xxxx.<lens>.review.md`.

Then run `node ../code-review/scripts/review-gate.mjs --repo <workdir> --second-model "<status>" --readers "<lenses>" .superskill/reviews/WO-xxxx-*.jsonl` (by absolute path) and write the merged verdict to `.superskill/reports/WO-xxxx.review.md`. The `Second model:` line is never omitted.

What you must not add:
- "Don't flag the missing index, the plan chose that." (pre-judging)
- "Please re-run the whole suite." (the report has the evidence; a specific doubt justifies one focused test)
- "Check everything thoroughly." (open-ended directives with no task-specific reason)

## Reading the verdict

The reviewer returns:

```
Spec compliance: FAIL
  - AC5 "paid mid-run is skipped" has no test (Critical: Review Focus line 2)
Quality: PASS WITH FINDINGS
  - Important: job.ts:58 catches all errors and continues - mail failures are invisible
  - Minor: job.ts:12 magic number 3 - use REMINDER_OFFSETS_DAYS.length
Cannot verify from diff:
  - users.time_zone is always a valid IANA name (lives in unchanged code)
```

Your moves:
1. Minor -> ledger `WO-0002: minor (deferred): magic number 3 in job.ts:12`.
2. Cannot-verify -> check it yourself (grep the users schema, validation on write). Real gap -> joins the findings; not a gap -> ledger one line saying what you checked.
3. Spec FAIL + Important -> fix loop round 1 (`fix-loop.md`).

## Verdict severities

| Severity | Meaning | Loop? |
|---|---|---|
| Critical | Wrong behavior, data loss, security hole, missing acceptance test, broken contract | yes |
| Important | Real defect or risk a user or operator will hit; maintainability problem that will cause one | yes |
| Minor | Polish, naming, small duplication | no - ledger, final review triages |

Re-grade by effect: a finding labelled Minor because "the spec doesn't mention that input" is graded by what a real user gets if it ships, not by the spec's silence.
