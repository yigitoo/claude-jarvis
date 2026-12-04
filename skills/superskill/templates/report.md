---
work_order: {{id}}
title: {{title}}
role: {{role}}
status: DONE
date: {{date}}
---

# Report: {{id}} - {{title}}

<!-- status: DONE | DONE_WITH_CONCERNS | BLOCKED | NEEDS_CONTEXT
     A report is a claim. The reviewer will re-run the evidence. -->

## Summary

What was done, in two or three sentences.

## Files changed

- `path/to/file` - what changed

## Acceptance criteria

| Criterion | Covered by (test / check) | Result |
|---|---|---|
| Given ... when ... then ... | `tests/...` | pass |

## Evidence

Commands run in this session, with the relevant output:

```text
$ <test command>
<output: N passed, 0 failed>
$ <lint / typecheck command>
<output>
```

## Concerns (DONE_WITH_CONCERNS)

- ...

## Blocker or missing context (BLOCKED / NEEDS_CONTEXT)

What is needed, from whom, and what was tried.

## Follow-ups (not done - out of scope)

- ...
