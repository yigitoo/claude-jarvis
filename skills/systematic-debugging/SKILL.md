---
name: systematic-debugging
description: Use when hitting any bug, failing or flaky test, error, crash, wrong output, regression, build or CI failure, deploy failure, "works on my machine", or slow endpoint - before proposing any fix, and especially under time pressure, after a fix did not work, or when tempted to "just try" a change.
---

# Systematic Debugging

## Overview

Find the root cause, then fix it once. Guess-and-check feels fast and is the slowest path there is: every blind fix adds a variable, hides the original signal, and often creates a second bug.

**Core principle:** a fix without a root cause is a symptom patch. Symptom patches come back.

**Violating the letter of this process is violating the spirit of debugging.**

## When to use

Any technical problem: failing tests, production errors, wrong output, flaky tests, performance regressions (with `performance-optimization`), build/CI failures, deploy failures, integration issues, UI that breaks in one browser.

**Especially when:**
- You are under time pressure ("prod is down") - emergencies make guessing tempting.
- "One quick fix" looks obvious.
- A previous fix did not work, or you have tried several.
- You do not fully understand the system or the error.

**Not for:** designing new features (use `writing-plans`), or a known missing feature (that is `test-driven-development`).

## The Iron Law

```
NO FIXES WITHOUT ROOT CAUSE INVESTIGATION FIRST
```

Until Phase 1 is complete you may not propose a fix - not in code, not in chat. A message that starts "Here are the likely fixes:" before any investigation is a violation.

## The four phases

Complete each phase before the next. Create a todo per phase; for Phase 1, a todo per numbered step.

### Phase 1 - Root cause investigation

1. **Read the error completely.** The full stack trace, every frame, line numbers, error codes, and the warnings printed *before* the error. The answer is often printed. Copy the exact text into your notes.
2. **Reproduce it reliably.** Exact steps, input, environment, command. Record the hit rate ("fails 10/10", "fails 3/50"). Intermittent? Capture data (logs, timestamps, seeds, request IDs) until you can trigger it on demand. Do not fix an unreproduced bug.
3. **Check what changed.** `git log -p --since="3 days ago" -- <paths>`, `git diff <last-good>..HEAD`, lockfile diffs, config/env/flag changes, infra changes, data changes. With a known-good commit, let git find it: `git bisect start <bad> <good> && git bisect run <test command>`.
4. **Instrument boundaries in multi-component systems.** For each hop (browser -> API -> service -> DB; CI -> build -> sign -> deploy): log what enters, what leaves, and whether config/env actually propagated. Run once. The evidence shows *which* layer breaks; investigate only that one.
5. **Trace the bad value backward** to where it was created. Fix at the origin, not where it finally exploded. Technique: `references/root-cause-tracing.md`.

**Exit criterion:** one sentence - "X happens because Y, introduced by Z" - with evidence you can show (log line, diff, trace, failing test).

### Phase 2 - Pattern analysis

1. **Find working code that is similar** in the same codebase (another endpoint, another job, the same component on another page).
2. **Read the reference completely.** Applying a library pattern or an example? Read every line of the relevant docs/example, not a skim.
3. **List every difference** between working and broken, however small. Do not pre-filter with "that can't matter".
4. **Map dependencies and environment:** config, env vars, versions, feature flags, data shape, ordering, timing, locale, timezone, OS, browser, CPU count, file-system case sensitivity.

### Phase 3 - Hypothesis and test

1. Write **one** hypothesis down: "I think X is the root cause because Y."
2. Test it with the **smallest possible change or observation** - one variable at a time. Often an observation (a log line, a debugger breakpoint, a query) beats a code change.
3. Confirmed -> Phase 4. Refuted -> form a new hypothesis from what you learned. **Do not stack a second change on top of the first**; revert experimental edits.
4. Do not know? Say "I don't understand X yet" and gather more data, read more, or ask. Pretending is how fix number three happens.

### Phase 4 - Fix

**REQUIRED SUB-SKILL:** `test-driven-development` - load it now; the fix follows its RED-GREEN cycle.

1. **Failing test first** that reproduces the bug at the lowest level that shows it (`test-driven-development`). No framework? A script that exits non-zero, later promoted to a real test.
2. **One fix, at the root cause.** No bundled refactors, no "while I'm here".
3. **Verify** (`verification-before-completion`): regression test green, full suite green, the original symptom gone *in the original environment* (browser, staging, the CI job). Prove the test guards the bug: revert fix -> RED, restore -> GREEN.
4. **Harden in proportion** when the bug class can recur: validate where bad data enters, assert where it was relied on, add a log/metric so the next occurrence is visible. Technique: `references/defense-in-depth.md`.
5. **Fix did not work? Stop and count attempts.**
   - Fewer than 3: back to Phase 1 with the new information.
   - **3 or more: stop fixing and question the architecture** (below).

### After 3 failed fixes - question the architecture

Signs the design, not a line of code, is wrong:

- Each fix exposes new shared state or coupling somewhere else.
- Each fix needs a large refactor to land.
- Each fix creates a new symptom elsewhere.

Stop and write it up: what you tried, what each attempt revealed, why the pattern looks unsound, and 2-3 options (including "redesign this part"). As an implementer, report `BLOCKED` with that write-up. As the PM, it is the user's decision if it changes scope or a contract; otherwise make and log a ruling (`orchestrating-agents`). No fix number four without that discussion.

## Worked example

Symptom (CI only): `test/billing/invoice.test.ts > totals March invoices` fails with `expected 3 invoices, received 2`. Passes locally.

**Bad (guessing):** "Probably flaky - add `retry: 2`." Then "maybe a race - add `await sleep(100)`." Then "bump the timeout." Three changes, the test passes 9/10, the bug ships: invoices created at 23:30 on 31 March in UTC-5 land in April.

**Good (systematic):**

```
Phase 1  Read: assertion, not timeout. Reproduce locally: TZ=UTC npx vitest run invoice -> fails 10/10;
         TZ=Europe/Istanbul -> passes. CI runs in UTC. What changed: commit 4f2a1c9 switched
         the month filter from SQL date_trunc to JS `new Date(y, m, 1)` (local time).
Phase 2  Working sibling: monthly-usage report uses Date.UTC(...) - passes in every TZ.
Phase 3  Hypothesis: month boundaries are built in local time; in UTC the 31 Mar 23:30-05:00 invoice
         (= 1 Apr 04:30Z) falls outside March. Observation: log the boundaries -> 2026-03-01T00:00Z..
         2026-04-01T00:00Z in UTC; shifted by 3 h in Istanbul. Confirmed.
Phase 4  RED: test 'includes an invoice at 23:30 on the last day in the account timezone (America/New_York)'
         fails in every TZ. Fix: build boundaries in the account's timezone (one function, monthRange(tz)).
         GREEN in TZ=UTC, TZ=Asia/Tokyo, TZ=America/New_York. Revert -> RED. Restore -> GREEN.
Harden   CI matrix runs the billing suite in 2 timezones; lint rule bans `new Date(y, m, d)` in src/billing.
```

## Special cases

| Situation | Technique |
|---|---|
| Flaky test | Loop it (`for i in $(seq 50); do <cmd> || break; done`, `--repeat-each`, `-count=50`). Look for shared state, ordering, real time, real network, unawaited promises. Replace sleeps with condition waits (`references/condition-based-waiting.md`). |
| Passes alone, fails in suite (pollution) | Find the polluting test: `bash scripts/find-polluter.sh` (see below). Then fix isolation, not the victim. |
| Only fails in CI | Diff environments: OS, runtime version, env vars, TZ, locale, CPU count, case-sensitive FS, secrets present. Reproduce in the CI image locally (`docker run` the same image). |
| Production only | Logs, traces, metrics first (`operations-sre`); correlate by request ID. Reproduce with production-shaped data in staging - never experiment on prod. |
| Performance regression | Measure before guessing: profiler, `EXPLAIN (ANALYZE, BUFFERS)`, flame graph, browser trace (`performance-optimization`). |
| Frontend rendering bug | Reproduce in a real browser (`browser-qa`). Console, network panel, hydration warnings, server vs client data, CSS cascade. |
| Heisenbug (disappears when observed) | Logging changes timing; prefer non-invasive capture (record/replay, core dumps, ring-buffer logs), and suspect races. |
| Truly environmental or external | Document what you checked, add handling (timeout, retry with backoff and jitter, clear error) and monitoring. Most "no root cause" cases are unfinished investigations - say honestly which this is. |
| ML training that "does not learn" | Overfit one batch first; check data pipeline, labels, loss sign, learning rate, shapes (`ml-research`). |

### Finding a polluting test

```bash
# Which test file leaves .tmp/state.db behind?
bash <skill-dir>/scripts/find-polluter.sh --check '.tmp/state.db' \
  --files 'test/**/*.test.ts' --cmd 'npx vitest run {}'

# Which test file, run before the victim, makes the victim fail?
bash <skill-dir>/scripts/find-polluter.sh --victim test/billing/invoice.test.ts \
  --files 'test/**/*.test.ts' --cmd 'npx vitest run --no-file-parallelism {}'
```

`<skill-dir>` is the directory this SKILL.md lives in; run from the project root. `--help` lists all options (vitest, jest, pytest, go examples). Exit 1 = polluter found, 3 = the victim fails on its own (not pollution).

### Tool quick-start

```bash
# Let git find the commit that broke it (test cmd exits 0 = good, non-zero = bad, 125 = skip)
git bisect start HEAD v1.4.0 && git bisect run npx vitest run test/billing/invoice.test.ts; git bisect reset

# Loop a flaky test until it fails, keeping the failing output
for i in $(seq 100); do npx vitest run -t 'totals March' > /tmp/run.log 2>&1 || { echo "failed on run $i"; break; }; done

# Node: break in a test with Chrome DevTools (chrome://inspect)
node --inspect-brk ./node_modules/vitest/vitest.mjs run --no-file-parallelism test/billing/invoice.test.ts

# Python: drop into the debugger at the failure
python -m pytest tests/test_invoice.py -x --pdb

# What changed in dependencies between two commits
git diff v1.4.0..HEAD -- package-lock.json | grep -E '^[+-]\s+"version"' | head
```

## Debug log (put in the report or PR body)

```
Symptom:      <what the user/test sees; exact error text>
Reproduction: <command or steps>  - reproduces N/N
Root cause:   <X happens because Y, introduced by Z>  - evidence: <log line / diff / trace>
Fix:          <one change, file:line>
Regression:   <test name> - RED before, GREEN after (output pasted); revert check done
Attempts:     <count; what each earlier attempt taught>
Hardening:    <validation/assertion/monitoring added, or "none needed: reason">
Follow-ups:   <out-of-scope items>
```

## Common rationalizations

| Excuse | Reality |
|---|---|
| "Quick fix now, investigate later" | Later never comes, and the quick fix hides the evidence. |
| "Issue is simple, no process needed" | Simple bugs have root causes too; the process is fast for them. |
| "Emergency - no time for process" | Systematic is faster than thrashing, most of all in an emergency. |
| "Let me just try changing X" | That is guessing. State a hypothesis you can test. |
| "I'll change a few things and rerun" | You won't know which mattered or which broke something else. |
| "It's probably X" | Probably is not evidence. Check it. |
| "I see the problem" (before reading the trace) | You see a symptom. Trace it to the origin. |
| "Skip the test, I'll verify by hand" | Untested fixes come back. |
| "The reference is long, I'll adapt the pattern" | Partial understanding produces the next bug. Read it all. |
| "Add a retry / bump the timeout" | That hides a race or a slow dependency. Find which. |
| "One more attempt" (after 2 failures) | Three failures means the design is suspect. Stop. |
| "It's flaky, rerun CI" | Flaky is a bug with a low hit rate. Loop it and find it. |

## Red flags - STOP and return to Phase 1

- Proposing fixes before tracing the data flow.
- "Just try X and see."
- Several changes in one run.
- "I don't fully understand, but this might work."
- Fixing where the error appears instead of where the bad value came from.
- Adding sleeps, retries or bigger timeouts as the fix.
- Each fix reveals a new problem in a different place.
- Attempt number 3 failed and you are typing attempt number 4.

**User signals that you are guessing:** "Is that actually happening?", "Did you check...?", "Stop guessing", "Will it show us...?", "We're going in circles". When you hear one, stop and return to Phase 1.

## Quick reference

| Phase | Key activities | Done when |
|---|---|---|
| 1. Root cause | Read error, reproduce, check changes, instrument boundaries, trace back | "X because Y, introduced by Z" with evidence |
| 2. Pattern | Working sibling, full reference read, list differences, map env | Differences listed |
| 3. Hypothesis | One hypothesis, smallest test, one variable | Confirmed or replaced |
| 4. Fix | Failing test, one fix, verify, harden, count attempts | Regression test RED->GREEN, suite green, symptom gone |

## Integration

- **Uses:** `test-driven-development` (reproducing test), `verification-before-completion` (proof), `browser-qa` (UI repro), `performance-optimization` (speed bugs), `operations-sre` (production evidence).
- **Escalation:** `orchestrating-agents` (how the PM handles a `BLOCKED` report), `git-workflow` (bisect, focused `fix:` commit).
- **Shared assets:** `../superskill/templates/report.md` (debug log goes in Evidence/Concerns).
- **References:** `references/root-cause-tracing.md`, `references/defense-in-depth.md`, `references/condition-based-waiting.md`; script `scripts/find-polluter.sh`.

Adapted from obra/superpowers systematic-debugging (MIT).
