---
work_order: {{ID}}
title: "{{TITLE}}"
role: {{ROLE}}
status: DONE
date: {{DATE}}
---

<!-- status: DONE | DONE_WITH_CONCERNS | BLOCKED | NEEDS_CONTEXT
  DONE                - all acceptance criteria met, evidence below.
  DONE_WITH_CONCERNS  - met, but something deserves the PM's attention (list under Concerns).
  BLOCKED             - cannot proceed; say exactly what blocks and what would unblock.
  NEEDS_CONTEXT       - a question only the PM/user can answer; ask it precisely.
Saved to .superskill/reports/{{ID}}.md. Reviewers do not trust this report - they re-run the evidence. -->

# Report: {{ID}} - {{TITLE}}

## Status

**DONE** <!-- one of the four statuses -->

```
Failed or skipped: <each check that failed or was not run, or "none">
Unverified: <each claim without fresh evidence, or "none">
Also changed: <files or behavior outside the work order, or "none">
```

<!-- One or two sentences: what was done. -->

## Acceptance criteria

| # | Criterion | Met? | Proof (test name / command / screenshot) |
|---|---|---|---|
| 1 | | yes | |

## Files changed

<!-- Paths with one-line purpose. Explain any file outside the work order's Files list. -->
- `path/to/file` - 

## Evidence

<!-- Commands actually run in this session and their real output (trimmed). No "should pass". -->

```text
$ <command>
<output>
```

## Concerns

<!-- Risks, shortcuts, assumptions, rulings you made, anything the reviewer should look at first. "None" if none. -->

## Blockers / questions

<!-- For BLOCKED or NEEDS_CONTEXT: the exact blocker or question, what you tried, options you see with a recommendation. -->

## Follow-ups

<!-- Out-of-scope work you noticed. Do not do it; list it for the PM. -->
- 
