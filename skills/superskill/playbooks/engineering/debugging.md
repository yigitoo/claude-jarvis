# Systematic Debugging

## Purpose / When to use

Find the root cause, then fix it once. Guess-and-check feels fast and is the slowest path there is: each blind fix adds a variable, hides the original signal and often creates a second bug.

Use for any technical problem: failing tests, production errors, wrong output, flaky tests, slow endpoints, build or CI failures, deploy failures, "works on my machine", UI that renders wrong in one browser.

Use it **especially** when you are under time pressure, when "one quick fix" looks obvious, when a previous fix did not work, or when you do not fully understand the system.

## Iron Law

```
NO FIXES WITHOUT ROOT CAUSE INVESTIGATION FIRST
```

Until Phase 1 is done you may not propose a fix - not in code, not in chat. "Here are the likely fixes" before investigating is a violation.

## The four phases

Finish each phase before starting the next.

### Phase 1 - Root cause investigation

1. **Read the error completely.** Full stack trace, every line number, error codes, warnings that came before it. The answer is often printed.
2. **Reproduce it reliably.** Exact steps, inputs, environment. Write it down. If it is intermittent, capture data (logs, timestamps, seeds) until you can trigger it on demand - do not guess around an unreproduced bug.
3. **Check what changed.** `git log -p --since=...`, `git diff <last-good>..HEAD`, dependency lockfile diffs, config and env changes, infra changes, data changes. If you have a known-good commit, `git bisect run <test command>` finds the culprit mechanically.
4. **Instrument boundaries in multi-component systems.** For each hop (browser -> API -> service -> DB, or CI -> build -> deploy): log what enters and what leaves, and confirm env/config actually propagated. Run once. The evidence shows *which* layer breaks; investigate only that one.
5. **Trace the bad value backward.** Where was it produced? Who called that with it? Keep going up the stack until you reach the origin. Fix at the origin, not where it finally exploded.

Output of Phase 1: a sentence of the form "X happens because Y, introduced by Z", backed by evidence you can show.

### Phase 2 - Pattern analysis

1. **Find working code that is similar** in the same codebase (another endpoint, another component that does this right).
2. **Read the reference completely** if you are applying a pattern or library - every line of the relevant docs or example, not a skim.
3. **List every difference** between working and broken, however small. Do not pre-filter with "that can't matter".
4. **Map dependencies**: config, env vars, versions, feature flags, data shape, timing, locale/timezone, browser.

### Phase 3 - Hypothesis and test

1. Write down **one** hypothesis: "I think X is the root cause because Y."
2. Test it with the **smallest possible change** or observation. One variable at a time.
3. Confirmed -> Phase 4. Refuted -> new hypothesis from what you learned. Do not stack a second change on top of the first.
4. Don't know? Say "I don't understand X yet" and gather more data, read more, or ask. Pretending is how the third failed fix happens.

### Phase 4 - Fix

1. **Failing test first** that reproduces the bug at the lowest level that shows it (`playbooks/engineering/tdd.md`). No framework? A one-off script that exits non-zero is acceptable, then promote it to a real test.
2. **One fix, at the root cause.** No bundled refactors, no "while I'm here".
3. **Verify**: regression test passes, full suite passes, the original symptom is gone in the original environment (browser, staging, the CI job). Prove the test guards the bug: revert fix -> red, restore -> green.
4. **Harden if the bug class is likely to recur**: validate at the boundary where bad data enters, add an assertion at the layer that relied on it, add a log/metric so the next occurrence is visible. Keep this proportional.
5. **Fix didn't work?** Stop. Count attempts.
   - Fewer than 3: back to Phase 1 with the new information.
   - **3 or more: stop fixing and question the architecture** (below).

### After 3 failed fixes - question the architecture

Signs the design, not a line of code, is the problem:

- Each fix exposes new shared state or coupling somewhere else.
- Each fix needs a large refactor to land.
- Each fix creates a new symptom elsewhere.

Stop and write it up: what you tried, what each attempt revealed, why you think the pattern is unsound, and 2-3 options (including "redesign this part"). As an implementer, report `BLOCKED` with that write-up. As the PM, this is a decision for the user if it changes scope or the contract; otherwise make and log a ruling. Do not attempt fix number four without that discussion.

## Special cases

| Situation | Technique |
|---|---|
| Flaky test | Run it in a loop (`--repeat`, `-count=50`, `for i in $(seq 50)`). Look for shared state, ordering, real time, real network, unawaited promises. Replace sleeps with waiting on a condition. |
| Test pollution (passes alone, fails in suite) | Bisect the test files: run the suspect with each half of the suite until one polluter remains. |
| Only fails in CI | Diff the environments: OS, runtime version, env vars, timezone, locale, CPU count, file system case sensitivity, secrets present or not. Reproduce in the CI image locally. |
| Production only | Logs, traces and metrics first (`playbooks/backend/operations.md`). Correlate by request ID. Reproduce with production-shaped data in staging, never by experimenting on prod. |
| Performance regression | Measure before guessing: profiler, query plan (`EXPLAIN ANALYZE`), flame graph, Lighthouse/trace for frontend. Fix the top item, measure again. |
| Frontend rendering bug | Reproduce in a real browser (`playbooks/engineering/qa.md`). Read the console and network panel. Check hydration warnings, server vs client data, CSS cascade. |
| Truly environmental / external | Document what you checked, add handling (retry with backoff, timeout, clear error message) and monitoring. Most "no root cause" cases are unfinished investigations - be honest about which this is. |

## Debug log (put in the report)

```
Symptom:      <what the user/test sees, exact error>
Reproduction: <steps or command> - reproduces N/N times
Root cause:   <X happens because Y, introduced by Z> - evidence: <log line, diff, trace>
Fix:          <one change, file:line>
Regression:   <test name> - RED before fix, GREEN after (output pasted)
Attempts:     <count; what earlier attempts taught>
Follow-ups:   <hardening or monitoring not done in this scope>
```

## Red flags

| Thought | Reality |
|---|---|
| "Quick fix now, investigate later" | Later never comes, and the quick fix hides the evidence. |
| "Let me just try changing X" | That is guessing. Form a hypothesis you can state. |
| "I'll change a few things and rerun" | You won't know which one mattered, or which one broke something else. |
| "It's probably X" | Probably is not evidence. Check it. |
| "I see the problem" (before reading the trace) | You see a symptom. Trace it to the origin. |
| "Skip the test, I'll verify by hand" | Untested fixes come back. Test first. |
| "Emergency - no time for process" | Systematic is faster than thrashing, especially in an emergency. |
| "The reference is long, I'll adapt the pattern" | Partial understanding produces the next bug. Read it all. |
| "One more attempt" (after 2 failures) | Three failures means the design is suspect. Stop and question it. |
| "Each fix reveals a new problem elsewhere" | That is the architecture talking. Escalate. |
| "Add a retry / bump the timeout" | That hides a race or a slow dependency. Find which. |

User signals that you are guessing: "Is that actually happening?", "Stop guessing", "Did you check...?", "We're going in circles". When you hear them, return to Phase 1.

## Outputs

- Regression test + fix in one focused commit (`fix: ...`).
- Debug log in the report (or in the PR body for direct work).
- Follow-up items for hardening or architecture concerns.

## Related

- `playbooks/engineering/tdd.md` - writing the reproducing test.
- `playbooks/engineering/verification.md` - proving the fix.
- `playbooks/engineering/qa.md` - reproducing UI bugs in a real browser.
- `playbooks/backend/operations.md` - logs, traces, incidents.
- `playbooks/pm/orchestration.md` - how the PM handles a BLOCKED report.

Adapted from obra/superpowers systematic-debugging (MIT).
