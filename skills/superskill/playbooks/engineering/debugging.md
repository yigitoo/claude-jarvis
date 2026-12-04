# Systematic debugging

**Purpose:** fix the cause, not the symptom. Guess-and-check feels fast and is the slowest path there is.
**Owner:** whoever owns the failing area; the PM routes any "fix / broken / error / why does" request here first.
**Adapted from:** obra/superpowers `systematic-debugging` (MIT) and gstack `/investigate` ideas - see `NOTICE.md`.

## When to use

Any test failure, production bug, build or CI failure, flaky test, performance regression, integration error or "it works on my machine". Use it *especially* under time pressure, after a fix already failed, or when the cause seems obvious.

## The Iron Law

```
NO FIXES WITHOUT ROOT CAUSE INVESTIGATION FIRST
```

Until phase 1 is complete you may not propose a fix, only hypotheses and evidence-gathering steps.

## Phase 1 - Root cause investigation

1. **Read the error completely.** Full stack trace, error codes, file:line, the first error (not the last cascade).
2. **Reproduce reliably.** Exact steps, inputs, environment. Not reproducible -> gather more data (logs, traces, request IDs), do not guess.
3. **Check what changed.** `git log -p`, `git diff <last-good>..HEAD`, dependency bumps, config/env changes, data changes, infra changes. `git bisect` when a good commit is known.
4. **Instrument boundaries in multi-component systems.** For each hop (browser -> API -> service -> DB -> queue -> worker) log what enters and what leaves, once, to find *where* it breaks. Use existing traces (OpenTelemetry) before adding logs.
5. **Trace the bad value backward.** Where did it originate? Who passed it? Keep going up until you find the source; fix there.

Output of phase 1, written down: *"Symptom X happens because Y at file:line, introduced by Z (evidence: ...)"*.

## Phase 2 - Pattern analysis

- Find similar code in the same repo that **works**. List every difference, however small.
- Read the reference implementation or library docs **completely** before adapting a pattern.
- Check assumptions: versions, env vars, time zones, locale, feature flags, permissions, caches, eventual consistency.

## Phase 3 - Hypothesis and test

1. One hypothesis: "I think X is the root cause because Y."
2. Smallest possible experiment that confirms or refutes it. One variable at a time.
3. Refuted? New hypothesis. Never stack a second change on top of a failed one - revert first.
4. Don't know? Say "I don't understand X yet" and gather more evidence. Pretending is how wrong fixes ship.

## Phase 4 - Fix

1. **Failing test first** that reproduces the bug at the lowest layer possible ([tdd.md](tdd.md)). Watch it fail for the bug's reason.
2. **One fix** at the root cause. No "while I'm here" refactors, no bundled cleanups.
3. **Verify:** the new test passes, the full suite passes, the original symptom is gone in the real environment ([verification.md](verification.md); for UI bugs, re-check in the browser via [qa.md](qa.md)).
4. **Defense in depth (optional, deliberate):** after fixing the source, add validation at the boundaries the bad value crossed, if cheap.

### The three-strikes rule

Count fix attempts. **After 3 failed fixes, stop fixing.** Each fix revealing a new problem elsewhere, or needing "a big refactor to work", means the architecture or the mental model is wrong. Write up what you learned and escalate: as an implementer report **BLOCKED** to the PM; as PM, decide whether to re-plan (new work order / ADR) or bring it to the user.

## Special cases

| Situation | Approach |
|---|---|
| Flaky test | Run it in a loop (`--repeat-each`, `-count=50`) to measure; replace sleeps with condition-based waits; isolate shared state; find the test polluting others by bisecting test order |
| Performance regression | Measure first (profiler, query plan `EXPLAIN ANALYZE`, trace spans); compare with baseline; fix the top cost only; re-measure |
| Production incident | Mitigate first (rollback, feature flag off), then debug with this playbook; postmortem in [../pm/delivery.md](../pm/delivery.md) and runbooks in [../backend/operations.md](../backend/operations.md) |
| Truly environmental / external | Document what you checked, add handling (retry with backoff, timeout, clear error) and monitoring. 95% of "no root cause" is incomplete investigation |

## Checklist

- [ ] Error read in full; first failure identified
- [ ] Reliable reproduction written down
- [ ] Recent changes checked (diff/bisect)
- [ ] Root cause stated with file:line and evidence
- [ ] Failing regression test watched failing
- [ ] Single fix; suite green; symptom gone in real environment
- [ ] Report lists hypotheses tried and why they were rejected

## Red flags - return to phase 1

| Thought | Reality |
|---|---|
| "Quick fix now, investigate later" | Later never comes; the quick fix becomes the pattern. |
| "Let me just try changing X" | That is guessing. Form a hypothesis with evidence. |
| "I'll change three things and rerun" | You won't know which one mattered, and you add new bugs. |
| "It's probably X" | Probably is not evidence. Prove it. |
| "One more attempt" (after 2-3 failures) | Three strikes. Question the architecture. |
| "I'll skip the test, I can see it works" | Untested fixes don't stick. |
| "The error message is noise" | It usually contains the answer. Read it. |

## Outputs

- Regression test + fix commit (`fix(scope): ...` per [git-workflow.md](git-workflow.md))
- Report section: symptom, root cause, evidence, fix, verification, hypotheses rejected
- For incidents: postmortem notes and a runbook update

## Links

[tdd.md](tdd.md) | [verification.md](verification.md) | [qa.md](qa.md) | [code-review.md](code-review.md) | [../backend/operations.md](../backend/operations.md)
