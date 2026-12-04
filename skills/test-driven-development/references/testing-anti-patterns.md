# Testing anti-patterns

Load this when writing or changing a test, adding a mock or fake, adding a test helper or cleanup method, or when a reviewer asks "is this test real?". Part of `test-driven-development`.

Two principles govern everything below:

```
1. Every test names the break it catches.
2. Every test exercises the real thing, mocking only what cannot run in a test.
```

A test written first and watched failing against real code satisfies both almost automatically. Most anti-patterns appear when tests are written after the code, or to hit a coverage number.

## Gate: before writing the test body

```
Name the production change that would make this test fail.
  Cannot name one                 -> redesign around an observable behavior
  "If the source text changes"    -> run the artifact, assert its effects
  Only intentional decisions      -> change detector; test the behavior that depends on the decision
Is the expected value derived without the code under test?
  No -> replace it with a literal or a hand-checked fixture
```

## Gate: before adding a mock or helper

```
List the real dependency's side effects. Keep the ones the test depends on real;
mock the slow/external level BELOW them.
Mock responses mirror the complete real structure, not just the fields you read.
A method only tests call belongs in test utilities, not on the production class.
About to assert on the mock itself? Unmock it, or delete the assertion.
```

## Catalog

### 1. Asserting on the mock

```ts
// BAD: passes as long as the mock exists; says nothing about the component
render(<Page />);
expect(screen.getByTestId('sidebar-mock')).toBeInTheDocument();

// BAD: the only assertion is the call count of a stub
expect(sendEmail).toHaveBeenCalledTimes(1);

// GOOD: assert the behavior a user or caller observes
render(<Page />);
expect(screen.getByRole('navigation', { name: 'Projects' })).toBeInTheDocument();

// GOOD: a fake that records, plus an assertion on the observable outcome
const outbox = new InMemoryOutbox();
await inviteMember({ outbox, ...deps }, { email: 'ana@example.test' });
expect(outbox.messages).toEqual([
  expect.objectContaining({ to: 'ana@example.test', template: 'member-invite' }),
]);
```

Call-count assertions are legitimate only when the count *is* the contract (e.g. "the payment provider is called exactly once per order even on retry"). Then say so in the test name.

### 2. Mirror assertions (expected value computed by the code under test)

```ts
// BAD: both sides come from the same builder - always equal
const expected = buildSearchQuery({ tag: 'urgent' });
expect(buildSearchQuery({ tag: 'urgent' })).toBe(expected);

// BAD: re-implements the logic in the test; a shared bug passes
const expected = items.reduce((s, i) => s + i.price * i.qty, 0) * (1 + TAX);
expect(total(items)).toBe(expected);

// GOOD: hand-derived literals, table-driven
test.each([
  [{ tag: 'urgent' }, 'tag:"urgent"'],
  [{ tag: 'a b' }, 'tag:"a b"'],
  [{ tag: 'say "hi"' }, 'tag:"say \\"hi\\""'],
])('buildSearchQuery(%o) -> %s', (input, want) => {
  expect(buildSearchQuery(input)).toBe(want);
});
```

### 3. Change detectors

Tests that only fail on intentional decisions - a constant's value, exact copy, private structure - fire on every redesign and sleep through bugs.

```ts
// BAD
expect(MAX_RETRIES).toBe(5);

// GOOD: the behavior that depends on the decision
test('gives up after the 5th failed attempt', async () => {
  const flaky = failingTimes(10);
  await expect(withRetry(flaky.call)).rejects.toThrow();
  expect(flaky.attempts).toBe(5);
});
```

Snapshot tests of whole components are change detectors unless the snapshot is small, reviewed, and the thing under test *is* the rendered output (e.g. an email template). Prefer targeted assertions.

### 4. Testing source text instead of behavior

Grepping a script, config, prompt or skill file for a line proves only that the source is the source. Run the script on controlled input and assert output, exit code and side effects. Documents that instruct agents are tested by agent behavior (`writing-skills`); prose for humans earns no test.

### 5. Testing the framework

Asserting that the router calls a registered handler, that the ORM saves, that React re-renders on state change - that is the upstream project's test suite. Test *your* contract at your boundary: the route you register returns what the contract says, the query you emit returns the right rows, the payload you produce validates. When upstream behavior genuinely surprised you, write one narrow characterization test named after the assumption (`postgres returns NULLs last for DESC by default`).

Trivial code (constructors, getters, plain forwarding) earns a test only when it validates, normalizes, defaults, derives or causes side effects.

### 6. Over-mocking: mocking at the wrong level

```ts
// BAD: the mock swallows the cache write that duplicate detection later reads
vi.mock('./toolCatalog', () => ({ discoverAndCacheTools: vi.fn().mockResolvedValue(undefined) }));

// GOOD: mock only the slow process start; the cache write stays real
vi.mock('./mcpServerManager');
```

Before mocking a method, read it and list its side effects. If you are unsure what the test needs, run it against the real implementation first and watch what has to happen.

Signs you mock too much: mock setup is more than half the test; the test breaks when an internal function is renamed; you cannot explain why each mock is needed; you added mocks "to be safe". Switch to an integration test with real components (in-memory or containerized DB, local HTTP server, fake clock).

### 7. Partial mocks of real data

```ts
// BAD: real responses have `currency`; code downstream reads it; the test never notices
fetchMock.mockResolvedValue({ amount: 1200 });

// GOOD: a fixture that mirrors the documented structure in full, kept in one place
fetchMock.mockResolvedValue(fixtures.stripe.paymentIntent({ amount: 1200 }));
```

Keep fixtures next to the contract (generate from the OpenAPI schema or record once from a sandbox) so they drift together.

### 8. Loose doubles

A fake that accepts anything verifies nothing. When arguments, ordering or call counts are part of the contract, assert them. Give success, error and malformed branches each their own fixture, so the wrong branch cannot satisfy the expectation.

### 9. Test-only methods on production classes

```ts
// BAD
class SessionStore { /* ... */ resetForTests() { this.map.clear(); } }

// GOOD: construct a fresh instance per test, or keep cleanup in test utilities
function freshStore() { return new SessionStore(new Map()); }
```

Ask: is this method called only from tests? Does this class own the resource's lifecycle? A "yes, no" answer means the method belongs in test utilities.

### 10. Shared mutable state between tests

Module-level variables, a shared DB without per-test transactions or truncation, singletons with caches, environment variables set and not restored. Symptom: passes alone, fails in the suite (or the reverse), or depends on order. Fix: per-test setup, transactional tests, `afterEach` restores, random test order in CI. To find the polluting test, use `systematic-debugging` (`scripts/find-polluter.sh`).

### 11. Time and randomness

`new Date()`, `Date.now()`, `Math.random()`, `uuid()` inside logic under test make results depend on when and how often the test runs. Inject a clock and an ID/random source; in tests, use fixed values (`vi.useFakeTimers()` / `vi.setSystemTime()` for code you do not own; Playwright `page.clock` for browsers). Watch for month-end, DST and leap-day bugs: add those as explicit cases.

### 12. Sleeping instead of waiting

`await sleep(500)` passes on your laptop and fails in CI. Wait for the condition you actually need (`expect.poll`, Testing Library `findBy*`, Playwright auto-waiting assertions, a `waitFor(condition)` helper). See `systematic-debugging` `references/condition-based-waiting.md`. An arbitrary delay is acceptable only when the behavior under test *is* timing (debounce), and then it is documented.

### 13. Tests that can only fail by crashing

A test with no assertion, or whose only "assertion" is that no exception was thrown, catches crashes and nothing else. Every test asserts an outcome.

### 14. Coverage-driven tests

Tests written to move a percentage tend to call code without asserting meaningful results. Coverage is a map of what is *not* tested, not a goal. Use the mutation check instead: mentally break the code; which test fails?

### 15. Ignored, skipped, retried

`it.skip`, `test.only` left in, `@flaky` retries, `--retries=3` in CI to "stabilize". Each hides a real problem. A skipped test needs a reason and a follow-up item; a retried test is a bug report waiting to be written.

## The mutation check

Before finishing a test file, mentally apply each mutation to the production code; at least one test should fail for each:

- Wrong constant or argument (off by one, wrong unit).
- Wrong branch taken; condition inverted; `<` vs `<=`.
- Missing state change or side effect (row not written, event not emitted).
- Empty, null or default return.
- Missing validation for zero, empty, negative, unauthorized, other-tenant, malformed input.

A mutation nothing catches marks an unprotected behavior or a tautological test. Tools such as Stryker (JS/TS), mutmut (Python) or cargo-mutants (Rust) automate this for critical modules.

## Warning signs (quick scan)

| Sign | Likely anti-pattern |
|---|---|
| Setup and assertion use the same object or builder | Mirror assertion (2) |
| Test fails on every intentional change, never on bugs | Change detector (3) |
| Test greps file contents | Testing source text (4) |
| Test would still matter if only the framework remained | Testing the framework (5) |
| Assertion mentions `*-mock`, `mock.calls`, `toHaveBeenCalled` only | Asserting on the mock (1) |
| Mock setup longer than the test logic | Over-mocking (6) |
| Fixture has 2 fields; the real payload has 20 | Partial mock (7) |
| Method used only from `*.test.*` files | Test-only method (9) |
| Passes alone, fails in suite | Shared state (10) |
| `new Date()` / `sleep()` in the test or the code under test | Time (11) / Sleeping (12) |
| No `expect` / `assert` in the test | Crash-only test (13) |

Adapted from obra/superpowers test-driven-development writing-good-tests and testing-anti-patterns (MIT).
