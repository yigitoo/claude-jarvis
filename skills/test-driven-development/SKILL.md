---
name: test-driven-development
description: Use when implementing any feature, endpoint, component, migration or bug fix, before writing implementation code; when tempted to "add tests after", when a test passes on its first run, when code was written before its test, or when refactoring code that has no tests.
---

# Test-Driven Development

## Overview

Write the test first, watch it fail for the right reason, write the smallest code that makes it pass, then clean up on green.

**Core principle:** if you never saw the test fail, you do not know that it tests anything.

**Violating the letter of these rules is violating the spirit of these rules.** "I followed the intent" is not an exception.

## When to use

Always, in every discipline that writes code:

- New behavior: features, endpoints, handlers, components, hooks, CLI commands, jobs.
- Bug fixes: the failing test *is* the reproduction (`systematic-debugging`).
- Refactors: characterization tests first when the code has none.
- Behavior changes to tracking events, form logic, validation on marketing sites.

**Exceptions need the user's explicit OK** (or a PM ruling the user already approved):

| Exception | What replaces the test |
|---|---|
| Throwaway spike / prototype (`rapid-prototyping`) | Delete it afterwards; the real version starts from a test |
| Generated code (OpenAPI clients, ORM types) | Test the generator config or one consumer |
| Pure configuration, copy-only edits | `verification-before-completion` evidence (rendered output, build) |
| Visual-only tweaks | Screenshot check per `browser-qa` |

Thinking "skip it just this once" is the signal to not skip it.

## The Iron Law

```
NO PRODUCTION CODE WITHOUT A FAILING TEST FIRST
```

Wrote code before the test? Delete it and start from the test.

**No exceptions:**
- Do not keep it "as a reference".
- Do not "adapt" it while writing the test.
- Do not look at it while writing the test.
- Do not comment it out "for later". Delete means delete.

Tests written against existing code pass on the first run and prove nothing: they verify the cases you remembered, not the ones the test-first process would have made you discover.

## The cycle

```
   +-------------------------------------------------------------+
   |                                                             |
   v                                                             |
 RED: one failing test --> VERIFY RED --(wrong failure)--> fix the test
                              | fails for the expected reason
                              v
                         GREEN: minimal code --> VERIFY GREEN --(red)--> fix the CODE
                                                    | full suite green
                                                    v
                                              REFACTOR (stay green) --> next behavior
```

Create a todo for each step of each cycle when the work order has more than one behavior.

### 1. RED - write one failing test

- One behavior per test. If the name needs "and", split it.
- The name is a spec sentence: `rejects an expired invite token`, not `test3` or `invite works`.
- Exercise the real code path. Mock only what you cannot run in a test (third-party network, clock, randomness, slow external processes) - and never assert on the mock itself.
- **Name the break first.** Before writing the body, answer: "which production change would make this test fail?" If the honest answer is "none" or "only renaming a constant", redesign the test. See `references/testing-anti-patterns.md`.
- Expected values are literals or hand-checked fixtures, never computed by the code under test.

### 2. VERIFY RED - watch it fail (mandatory)

Run only that test. Confirm all three:

1. It **fails** on an assertion - it does not **error** (typo, import, missing fixture, syntax).
2. The failure message is the one you predicted.
3. It fails because the behavior is missing, not because setup is broken.

| What happened | Meaning | Action |
|---|---|---|
| Passes immediately | Behavior exists already, or the test cannot fail | Fix the test until it can fail; re-check your "name the break" answer |
| Errors (TypeError, import, 500 from a missing route) | Not a RED yet | Add the minimal stub (empty function, route returning 501) so it fails on the assertion |
| Fails with an unexpected message | You misunderstand the current behavior | Stop and find out why before writing code |

### 3. GREEN - minimal code

The simplest code that passes. No options nobody asked for, no "while I'm here", no generalization the tests do not demand (YAGNI). Hard-coding is fine when the next test will force the generalization ("triangulation").

### 4. VERIFY GREEN - watch it pass (mandatory)

- The new test passes.
- **The project's full test command passes** (`npm test`, `pytest`, `go test ./...`, `cargo test` - whatever the repo uses), not just your file. A scope statement in the work order bounds what you build, not what you verify.
- Output is pristine: no new warnings, deprecation notices, stray `console.log`, unhandled-rejection noise, or tests you skipped.
- Any failure you did not cause goes in your report by name. A red test you watched scroll past and did not mention is a falsified report.

New test still red? Fix the code, not the test. Changing the assertion to match the output is testing after.

### 5. REFACTOR - only on green

Remove duplication, rename for intent, extract helpers, move code to the right layer (`clean-code`). Run the tests after each step. Add no behavior - new behavior needs a new RED.

### 6. Repeat and commit

Next behavior, next failing test. Commit at coherent green points with Conventional Commits (`git-workflow`), test and code together.

## Worked example: a feature

Work order: "`POST /invites/:token/accept` returns 410 with problem type `invite-expired` when the invite is past `expiresAt`."

**RED**

```ts
// test/invites.accept.test.ts
import { describe, expect, test } from 'vitest';
import { buildApp } from '../src/app';
import { createInvite } from './factories';
import { fixedClock } from './clock';

describe('POST /invites/:token/accept', () => {
  test('rejects an expired invite with 410 invite-expired', async () => {
    const clock = fixedClock('2026-03-01T12:00:00Z');
    const app = buildApp({ clock });
    const invite = await createInvite(app, { expiresAt: '2026-03-01T11:59:00Z' });

    const res = await app.inject({ method: 'POST', url: `/invites/${invite.token}/accept` });

    expect(res.statusCode).toBe(410);
    expect(res.json()).toMatchObject({
      type: 'https://example.com/problems/invite-expired',
      status: 410,
    });
  });
});
```

The break it catches: removing or inverting the expiry check. The clock is injected because "now" is the one thing a test cannot control otherwise.

**VERIFY RED**

```
$ npx vitest run test/invites.accept.test.ts
 FAIL  test/invites.accept.test.ts > rejects an expired invite with 410 invite-expired
AssertionError: expected 200 to be 410
```

Expected: the route exists and accepts everything. Fails on the assertion, for the right reason.

**GREEN**

```ts
// src/invites/accept.ts
export async function acceptInvite(deps: Deps, token: string): Promise<Result> {
  const invite = await deps.invites.findByToken(token);
  if (invite.expiresAt <= deps.clock.now()) return problem(410, 'invite-expired');
  await deps.invites.markAccepted(invite.id, deps.clock.now());
  return ok({ projectId: invite.projectId });
}
```

There is deliberately no `invite-not-found` branch yet: no test demands it. It gets its own RED next. If you catch yourself typing a branch no test asked for, delete it - minimal means minimal.

**VERIFY GREEN**

```
$ npx vitest run
 Test Files  38 passed (38)
      Tests  211 passed (211)
```

**Next RED:** `returns 404 invite-not-found for an unknown token`, then `accepts an invite one second before expiry` (boundary), then `rejects an already-accepted invite with 409`.

**Bad version of the same work (do not do this):**

```ts
// Written AFTER the implementation, against a mock
test('accept works', async () => {
  const repo = { findByToken: vi.fn().mockResolvedValue({ expiresAt: new Date(0) }) };
  await acceptInvite({ invites: repo, clock: realClock } as any, 't');
  expect(repo.findByToken).toHaveBeenCalledWith('t');   // asserts the mock, not the behavior
});
```

Vague name, `as any`, real clock, partial mock, and the only assertion would pass even if the expiry check were deleted.

## Bug-fix variant

1. Reproduce the bug in a test at the lowest level that shows it. It must fail for the *reported* reason.
2. Find and fix the root cause (`systematic-debugging`), not the symptom.
3. Prove the test guards the bug: revert the fix -> RED; restore -> GREEN. Paste both.
4. Keep the test forever as the regression guard; name it after the behavior, not the ticket (`rounds totals half-even`, not `bug-1234`).

## Which test, at which level

| Change | Write first | Notes |
|---|---|---|
| Pure logic (pricing, parsing, validation) | Unit test, table-driven | Literal expected values; many cases are cheap |
| Endpoint / handler | Integration test against the contract, real DB (container or test schema) | Assert status, body shape, RFC 9457 problem type from `docs/superskill/contracts/` (`api-design`) |
| Migration | Run up (and down if supported) on a copy with representative rows | `data-modeling` |
| UI component behavior | Component test querying by role/label (Testing Library style) | Cover loading, empty, error, success, partial |
| Multi-page user flow | Playwright E2E | Few and critical; seed data via API, not UI (`browser-qa`) |
| Bug | Smallest test that reproduces it | Becomes the regression test |
| Analytics event | Assertion that the event fires with the agreed name and properties | Names from the tracking plan (`product-metrics`) |
| ML / data code | Shape and invariant tests on tiny fixtures; seeded determinism; one overfit-a-batch test | `ml-research` |

Prefer the lowest level that can show the behavior. Push E2E to the journeys a user would notice breaking.

## Good tests

| Quality | Good | Bad |
|---|---|---|
| Minimal | One behavior | `validates email and domain and whitespace` |
| Clear | Name reads as a spec | `works`, `test1`, `handles edge cases` |
| Honest | Asserts outputs and side effects | Asserts the mock was called N times |
| Independent expectations | Literal `want` values | Expected value built by the same helper |
| Isolated | Own data; any order; parallel-safe | Depends on rows a previous test inserted |
| Deterministic | Injected clock, seeded randomness, waits on conditions | `sleep(500)` and hope |
| Fast | ms for unit, seconds for integration | Real third-party network calls |

Before finishing a test file, run the **mutation check**: mentally change a constant, flip a branch, drop a side effect, return empty, skip a validation. At least one test must fail for each realistic mutation. Read `references/testing-anti-patterns.md` whenever you add a mock, a test helper, or a test-only method.

## When stuck

| Problem | Move |
|---|---|
| Do not know how to test it | Write the API call you wish existed, then the assertion. Unclear behavior is a question for the PM, not a guess. |
| Test is complicated | The design is complicated. Simplify the interface. |
| Must mock everything | Too coupled. Inject dependencies; move logic out of I/O (`clean-code` DIP). |
| Setup is huge | Extract builders/factories. Still huge? Split the unit. |
| Legacy code, no tests | Characterization tests around current behavior first (assert what it does today, even if odd), then change. |
| Time / dates | Inject a clock; never read the system time in logic under test. |
| Flaky test | A bug: shared state, ordering, real time, real network, unawaited promise. Never retry-until-green (`systematic-debugging`, condition-based waiting). |

## Common rationalizations

| Excuse | Reality |
|---|---|
| "Too simple to test" | Simple code breaks. The test takes a minute. |
| "I'll add tests after" | Tests written after pass immediately and prove nothing. You never saw them catch anything. |
| "Tests after achieve the same goal - spirit, not ritual" | Tests-after answer "what does it do?"; tests-first answer "what should it do?". The order is the point. |
| "I already tested it manually" | No record, no rerun, no edge cases. Not evidence. |
| "Deleting an hour of code is wasteful" | Sunk cost. Code you cannot trust is the waste. |
| "Keep it as reference while I write the tests" | You will adapt it. That is testing after. Delete it. |
| "Need to explore first" | Fine: spike, throw it away, then start with a test. |
| "Hard to test, so skip it" | Hard to test means hard to use. Fix the design. |
| "It passed on the first run, great" | It tests nothing new. Make it able to fail. |
| "Only my file needs to pass" | The suite is the bar. Run it. |
| "TDD slows me down" | Debugging in production is slower. |
| "The existing code has no tests" | Then you are the one adding them. Characterize first. |
| "This case is different because..." | It is not. Ask the user if you want an exception. |

## Red flags - STOP and start over

- Production code exists before its test.
- A new test passed on its first run.
- You cannot say why the test failed.
- "I'll write the tests later / in a follow-up."
- An assertion was edited to match the output.
- A mock is the subject of the assertion.
- A `skip`, `only`, `xit` or `@Ignore` you added is still there.
- "Just this once", "being pragmatic", "spirit not ritual".

**All of these mean: delete the untested code, write the test, watch it fail.**

## Verification checklist (before reporting DONE)

- [ ] Every new behavior has a test I saw fail first, for the expected reason.
- [ ] Each test names the break it catches; expectations are literals.
- [ ] Minimal code; no untested branches added "just in case".
- [ ] Full suite green; output pristine; no skips I added.
- [ ] Edge cases and error paths from the acceptance criteria covered.
- [ ] Mocks only at true boundaries; no assertion on a mock.
- [ ] Bug fixes: revert -> RED, restore -> GREEN shown.
- [ ] TDD evidence block pasted in the report.

Cannot tick them all? You skipped TDD. Go back.

## Evidence for the report

Paste into the work-order report (`../superskill/templates/report.md`, Evidence section):

```
TDD evidence
RED:   <command>  ->  <failing assertion line>   (expected because: <reason>)
GREEN: <command>  ->  <N passed, 0 failed>
SUITE: <full test command>  ->  <summary line, exit code>
REGRESSION (bug fixes): fix reverted -> <failing line>; restored -> <passing line>
```

## Quick reference

| Step | Command shape | Must see |
|---|---|---|
| RED | run one test (`vitest run file -t name`, `pytest path::test`, `go test -run Name ./pkg`) | Assertion failure with the predicted message |
| GREEN | same single test | Pass |
| SUITE | full project test command | 0 failures, 0 errors, no new warnings |
| REFACTOR | full suite after each step | Still green |
| BUG | revert fix, run; restore, run | RED then GREEN |

## Integration

- **Before:** `writing-plans` (work orders name the tests), `api-design` / `data-modeling` (contracts the tests assert against).
- **Together with:** `clean-code` (refactor step, seams for injection), `systematic-debugging` (bug-fix variant), `browser-qa` (E2E and regression tests from QA findings).
- **After:** `verification-before-completion` (evidence), `code-review` (tests lens), `git-workflow` (commit at green).
- **Shared assets:** `../superskill/templates/report.md` (evidence block), `../superskill/templates/test-plan.md` (levels and traceability per feature).
- **Reference:** `references/testing-anti-patterns.md` - mocks, mirror assertions, change detectors, test-only methods, flaky patterns.

Adapted from obra/superpowers test-driven-development (MIT).
