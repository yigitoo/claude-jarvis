# Test-Driven Development

## Purpose / When to use

Write the test first, watch it fail, write the smallest code that makes it pass, then clean up. If you never saw the test fail, you do not know that it tests anything.

Use for every behavior change, in every discipline:

- New features and endpoints (backend), components and flows (frontend), tracking events and form logic (marketing site work).
- Bug fixes - the failing test *is* the reproduction (`playbooks/engineering/debugging.md`).
- Refactors - characterization tests first if the code has none.

**Exceptions need the user's OK** (or a PM ruling the user already approved): throwaway spikes, generated code, pure configuration, copy-only changes, visual-only tweaks that are covered by a screenshot check instead. Thinking "skip it just this once" is the signal to not skip it.

## Iron Law

```
NO PRODUCTION CODE WITHOUT A FAILING TEST FIRST
```

Wrote code before the test? Delete it and start from the test. Do not keep it "as a reference", do not adapt it while writing the test. Tests written against existing code pass on the first run and prove nothing.

## The cycle: Red -> Green -> Refactor

### 1. RED - write one failing test

- One behavior per test. If the name needs "and", split it.
- Name states the behavior: `rejects an expired invite token`, not `test3`.
- Use the real code path. Mock only what you cannot run (network to third parties, clock, randomness) - and never assert on the mock itself.
- Before writing it, name the production change that would make it fail. If you cannot, the test is not testing anything.

```ts
test('rejects an expired invite token', async () => {
  const invite = await createInvite({ expiresAt: minutesAgo(1) });
  const res = await acceptInvite(invite.token);
  expect(res.status).toBe(410);
  expect(res.body.type).toBe('https://example.com/problems/invite-expired');
});
```

### 2. Verify RED - watch it fail (mandatory)

Run only that test. Confirm:

- It **fails** (an assertion), it does not **error** (typo, import, missing fixture).
- The failure message is the one you expected.
- It fails because the feature is missing, not because the setup is broken.

Passes immediately? You are testing behavior that already exists, or the test is wrong. Fix the test.

### 3. GREEN - the minimal code

Write the simplest code that passes. No extra options, no "while I'm here", no generalization the test does not demand (YAGNI). Hard-coding is fine if the next test will force the generalization.

### 4. Verify GREEN - watch it pass (mandatory)

- The new test passes.
- **The project's full test command passes** - not just your file. A scope boundary in the work order limits what you build, not what you verify.
- Output is pristine: no new warnings, no stray logs, no skipped tests you added.
- Any failure you did not cause goes in your report by name. Silently scrolling past a red test is a falsified report.

New test still fails? Fix the code, not the test.

### 5. REFACTOR - only on green

Remove duplication, improve names, extract helpers. Run tests after each step. Add no behavior.

### 6. Repeat

Next behavior, next failing test. Commit at green points (`playbooks/engineering/git-workflow.md`).

## Which test, at which level

| Change | Write first | Notes |
|---|---|---|
| Pure logic (pricing, validation, parsing) | Unit test | Fast, many cases, table-driven |
| Endpoint / handler | Integration test against the contract (real DB in a container or test schema) | Assert status, body shape, RFC 9457 error type - from `docs/superskill/contracts/` |
| Migration | Test that runs up (and down if supported) on a copy with representative data | See `playbooks/backend/data.md` |
| UI component behavior | Component test (Testing Library style: query by role/label, not class) | Covers states: loading, empty, error, success |
| User flow across pages | E2E test (Playwright) | Few and critical; seed data via API, not UI |
| Bug | The smallest test that reproduces it | Then keep it as the regression test |
| Copy, analytics events | Snapshot of copy keys / an assertion that the event fires with the agreed name and properties | Event names come from the tracking plan |

Prefer the lowest level that can show the behavior. Push E2E to the few journeys a user would notice breaking.

## Good tests

| Quality | Good | Bad |
|---|---|---|
| Minimal | One behavior | `validates email and domain and whitespace` |
| Clear | Name reads as a spec | `works`, `test1` |
| Honest | Asserts on outputs and side effects | Asserts the mock was called N times |
| Isolated | Own data, any order, parallel-safe | Depends on the previous test's rows |
| Deterministic | Fake clock, seeded randomness, waits on conditions | `sleep(500)` and hope |
| Fast | Milliseconds for unit, seconds for integration | Network calls to real third parties |

Keep test-only helpers in test utilities, never as methods on production classes. Understand what a dependency does (side effects, errors) before you replace it with a fake.

## Bug-fix variant

1. Reproduce the bug in a test (it must fail for the reported reason).
2. Fix the root cause (`playbooks/engineering/debugging.md`), not the symptom.
3. Prove the test is a real regression guard: revert the fix -> test fails; restore -> test passes.
4. Record RED and GREEN output in the report.

## When stuck

| Problem | Move |
|---|---|
| Don't know how to test it | Write the API you wish existed, then the assertion. Ask the PM if behavior is unclear. |
| Test is complicated | The design is complicated. Simplify the interface. |
| Must mock everything | Too coupled. Inject dependencies; move logic out of I/O. |
| Setup is huge | Extract builders/factories. Still huge? Split the unit. |
| Legacy code, no tests | Write characterization tests around current behavior first, then change. |
| Flaky test | Treat it as a bug: find the race or shared state. Never retry-until-green. |

## Evidence to put in the report

```
TDD evidence
RED:   <command>  ->  <failing line(s) and assertion message>  (expected because: <reason>)
GREEN: <command>  ->  <N passed, 0 failed>
SUITE: <full test command>  ->  <summary line>
```

## Checklist before saying done

- [ ] Every new behavior has a test that I saw fail first, for the expected reason.
- [ ] Minimal code; no untested branches I added "just in case".
- [ ] Full suite green; output pristine.
- [ ] Edge cases and error paths from the acceptance criteria are covered.
- [ ] Mocks only at true boundaries; assertions on real behavior.
- [ ] RED/GREEN evidence pasted in the report.

Cannot tick them all? You skipped TDD. Go back.

## Red flags

| Thought | Reality |
|---|---|
| "Too simple to test" | Simple code breaks. The test takes a minute. |
| "I'll add tests after" | Tests written after pass immediately and prove nothing. You never saw them catch anything. |
| "Tests after achieve the same goal" | Tests after answer "what does it do?". Tests first answer "what should it do?" |
| "I already tested it manually" | No record, no rerun, no edge cases. Not evidence. |
| "Deleting an hour of code is wasteful" | Sunk cost. Untrusted code is the waste. |
| "Keep it as reference while I write tests" | You will adapt it. That is testing after. Delete it. |
| "Need to explore first" | Fine - throw the spike away, then start with a test. |
| "Hard to test, so skip it" | Hard to test means hard to use. Fix the design. |
| "The test passes on first run, great" | It is testing nothing new. Fix the test. |
| "Only my file needs to pass" | The suite is the bar. Run it. |
| "This case is different because..." | It is not. Ask the user if you truly want an exception. |

## Outputs

- Tests committed alongside the code they drive.
- TDD evidence block in the work-order report (`templates/report.md`).

## Related

- `playbooks/engineering/debugging.md` - root cause before the fix.
- `playbooks/engineering/verification.md` - evidence before claims.
- `playbooks/engineering/qa.md` - browser-level checks and regression tests from QA findings.
- `playbooks/frontend/frontend.md`, `playbooks/backend/backend.md` - discipline-specific test setups.
- `templates/test-plan.md` - test plan for a work order or release.

Adapted from obra/superpowers test-driven-development (MIT).
