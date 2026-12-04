# Test-driven development

**Purpose:** make every behavior change provable. A test you watched fail is the only proof that it can catch the bug it claims to catch.
**Owner:** every implementer (frontend, backend, QA). Reviewers check the evidence.
**Adapted from:** obra/superpowers `test-driven-development` (MIT) - see `NOTICE.md`.

## When to use

- New features, endpoints, components, jobs, migrations with logic
- Bug fixes (the failing test *is* the reproduction - see [debugging.md](debugging.md))
- Refactors (characterization tests first if coverage is missing)
- Any work order whose Definition of Done says "tests"

**Exceptions - ask the PM (who asks the user if needed), never decide alone:** throwaway spikes, generated code, pure configuration, copy-only changes, visual-only CSS polish covered by visual review instead.

## The Iron Law

```
NO PRODUCTION CODE WITHOUT A FAILING TEST FIRST
```

Wrote code before the test? Delete it and start over from the test. Do not keep it "as reference" - you will adapt it, and that is testing after.

## The cycle: red -> green -> refactor

1. **RED - write one failing test.** One behavior, a name that states the behavior, real code paths (mocks only at true boundaries: network, clock, randomness, paid APIs).
2. **Verify RED (mandatory).** Run it. Confirm it *fails* (not errors), with the expected message, because the feature is missing - not because of a typo or import error. If it passes, you are testing existing behavior: fix the test.
3. **GREEN - minimal code.** The simplest code that passes. No options, flags or abstractions the test does not demand (YAGNI).
4. **Verify GREEN (mandatory).** Run the test, then the **project's full suite** before you call it done. Output must be pristine: no new warnings, no skipped tests you did not mention.
5. **REFACTOR - only when green.** Remove duplication, improve names, extract helpers. Re-run. No new behavior during refactor.
6. **Repeat** with the next acceptance criterion.

Map tests to the work order: each Given/When/Then acceptance criterion becomes at least one test whose name echoes it.

## What to test at which layer

| Layer | Use for | Typical tools (pick what the project uses) |
|---|---|---|
| Unit | Pure logic, validation, reducers, domain rules | Vitest/Jest, pytest, `go test`, cargo test, JUnit |
| Integration | DB queries, repositories, HTTP handlers against a real (containerized) DB | Testcontainers, test DB per run, supertest, httpx |
| Contract | Responses match the frozen OpenAPI/event schema | Schema validation in tests, Schemathesis, Prism, Pact |
| Component | UI states: empty, loading, error, success, disabled | Testing Library, Storybook interaction tests |
| End-to-end | Critical user journeys only (sign-up, checkout, core loop) | Playwright |
| Visual | Layout regressions on key screens | Playwright screenshots, Chromatic |

Prefer the lowest layer that proves the behavior. Keep e2e for the few journeys that would cost the business if broken.

## Good tests

| Quality | Good | Bad |
|---|---|---|
| Minimal | One behavior; "and" in the name means split it | `validates email and domain and whitespace` |
| Clear | Name states the behavior and outcome | `test1`, `works` |
| Honest | Asserts real outputs/state | Asserts that a mock was called |
| Deterministic | Controlled clock, seeded randomness, condition-based waits | `sleep(2000)` and hope |
| Independent | Own fixtures, any order | Depends on the previous test's data |

Before writing a test, name the production change that would make it fail. If you cannot, the test proves nothing.

## Bug fix example (shape)

```text
RED:    test('rejects empty email') -> run -> FAIL: expected "Email required", got undefined
GREEN:  add the guard -> run -> PASS; full suite -> 142/142 PASS
PROOF:  revert the guard -> test FAILS again -> restore -> PASS
```

The revert step proves the regression test actually guards the fix. Record it in the report.

## Checklist before reporting

- [ ] Every new behavior has a test that I watched fail for the right reason
- [ ] Each acceptance criterion in the work order maps to a named test
- [ ] Minimal implementation; nothing the tests do not require
- [ ] Full project suite run in this session, output pasted (count + exit code)
- [ ] No new warnings, flaky waits or `.only`/`.skip` left behind
- [ ] Edge cases: empty, max length, unicode, concurrency, permission denied, network failure (as relevant)
- [ ] TDD evidence (RED command + output, GREEN command + output) in the report

## When stuck

| Problem | Do this |
|---|---|
| Don't know how to test it | Write the API you wish existed, assertion first |
| Test is complicated | The design is complicated - simplify the interface |
| Must mock everything | Too coupled - inject dependencies |
| Huge setup | Extract builders/fixtures; still huge -> simplify design |
| Legacy code with no tests | Characterization test of current behavior first, then change |

## Red flags - stop and start over

| Thought | Reality |
|---|---|
| "Too simple to test" | Simple code breaks. The test takes a minute. |
| "I'll add tests after" | Tests written after pass immediately and prove nothing. |
| "I already tested it manually" | Manual checks are unrecorded and unrepeatable. |
| "Keep this code as reference" | You will adapt it. Delete means delete. |
| "Deleting hours of work is wasteful" | Sunk cost. Untrusted code is the waste. |
| "The test passed first time" | Then it was not testing the new behavior. Fix the test. |
| "Only my file's tests matter" | The work order bounds the deliverable, not the verification. Run the suite. |
| "TDD is dogma, I'm being pragmatic" | Debugging in production is the slow path. |

## Outputs

- Tests committed alongside code (same commit or test-first commit)
- TDD evidence section in the report (`../../templates/report.md`)
- Test plan updated if the work order has one (`../../templates/test-plan.md`)

## Links

- Bugs: [debugging.md](debugging.md) - root cause first, then the failing test
- Proving "done": [verification.md](verification.md)
- Browser-level checks: [qa.md](qa.md)
- Frontend testing specifics: [../frontend/frontend.md](../frontend/frontend.md)
- Backend testing specifics: [../backend/backend.md](../backend/backend.md)
