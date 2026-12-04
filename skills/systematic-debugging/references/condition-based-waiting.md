# Condition-based waiting

Part of `systematic-debugging`. Use when tests are flaky, pass alone but fail under load or in CI, time out in parallel runs, or contain `sleep`, `setTimeout`, `time.sleep`, `waitForTimeout` or "wait 500 ms" steps.

**Core principle:** wait for the condition you care about, not for a guess about how long it takes. A fixed delay is either too short (flaky on a slow CI runner) or too long (slow suite) - usually both, on different machines.

```
Test waits with a fixed delay?
  -> Is the delay itself the behavior under test (debounce, throttle, TTL, retry backoff)?
       yes -> use fake timers, or document why a real delay is needed (see "When a delay is correct")
       no  -> replace it with a wait on the condition
```

## The pattern

```ts
// BAD: guessing at timing
await new Promise((r) => setTimeout(r, 50));
expect(getResult()).toBeDefined();

// GOOD: wait for the condition, with a timeout and a description
await waitFor(() => getResult() !== undefined, 'result to be produced');
expect(getResult()).toMatchObject({ status: 'done' });
```

A minimal helper when your framework has none:

```ts
export async function waitFor<T>(
  condition: () => T | undefined | null | false | Promise<T | undefined | null | false>,
  description: string,
  { timeoutMs = 5000, intervalMs = 10 } = {},
): Promise<T> {
  const start = Date.now();
  for (;;) {
    const value = await condition();          // read fresh state on every iteration
    if (value) return value;
    if (Date.now() - start > timeoutMs) {
      throw new Error(`timed out after ${timeoutMs} ms waiting for ${description}`);
    }
    await new Promise((r) => setTimeout(r, intervalMs));
  }
}
```

Rules: always a timeout; always a description in the error; read the state inside the loop (never cache it before); poll at roughly 10-50 ms, not 1 ms.

## Use what your tools already provide

| Tool | Condition wait | Notes |
|---|---|---|
| Playwright | Web-first assertions auto-wait: `await expect(page.getByRole('status')).toHaveText('Saved')` | Never `page.waitForTimeout()` in tests; Playwright's docs discourage it |
| Playwright (non-DOM) | `await expect.poll(() => api.getJobStatus(id), { timeout: 10_000 }).toBe('done')` | Polls any async function |
| Playwright (block) | `await expect(async () => { const r = await request.get('/health'); expect(r.status()).toBe(200); }).toPass({ timeout: 10_000 })` | Retries the whole block |
| Testing Library | `await screen.findByRole('alert')`, `await waitFor(() => expect(x).toBe(1))` | `findBy*` = `getBy*` + wait |
| Vitest | `await vi.waitFor(() => expect(spy).toHaveBeenCalled(), { timeout: 2000, interval: 20 })` | Also `vi.waitUntil(cond)` |
| Jest | No built-in for non-DOM code; use the helper above or Testing Library's `waitFor` | |
| pytest | Small helper (below); for asyncio prefer awaiting the event/future itself | |
| Go (testify) | `assert.Eventually(t, func() bool { return q.Len() == 0 }, 2*time.Second, 10*time.Millisecond)` | `require.Eventually` to stop the test |

Python helper:

```python
import time

def wait_for(condition, description, timeout=5.0, interval=0.01):
    deadline = time.monotonic() + timeout
    while True:
        value = condition()
        if value:
            return value
        if time.monotonic() > deadline:
            raise TimeoutError(f"timed out after {timeout}s waiting for {description}")
        time.sleep(interval)
```

## Better than polling: await the thing itself

Polling is the fallback. When the code under test exposes the completion signal, wait on it directly:

- Return the promise/future from the function under test instead of firing and forgetting.
- Await an event: `await once(emitter, 'ready')` (Node `events.once`).
- Wait for the specific network response in a browser test: `await page.waitForResponse(r => r.url().endsWith('/api/save') && r.ok())`.
- Use the queue's "drain" or the job runner's test mode that executes synchronously.
- Inject a clock and advance it: `vi.useFakeTimers(); vi.advanceTimersByTime(300)` for debounce; Playwright `await page.clock.install()` then `await page.clock.runFor(300)`.

## Common patterns

| Waiting for | Condition |
|---|---|
| An event | `() => events.find((e) => e.type === 'DONE')` |
| A state | `() => machine.state === 'ready'` |
| A count | `() => items.length >= 5` |
| A file | `() => fs.existsSync(path)` |
| A DB row | `async () => db.job.findUnique({ where: { id } }).then((j) => j?.status === 'done')` |
| A port | `async () => fetch(url).then((r) => r.ok).catch(() => false)` |

## When a delay is correct

Only when timing *is* the behavior, and only after first waiting for the triggering condition:

```ts
await waitFor(() => tool.started, 'tool start');      // 1. wait for the trigger
await sleep(200);                                     // 2. the tool emits progress every 100 ms;
                                                      //    200 ms = 2 ticks, needed to observe partial output
expect(progressEvents.length).toBeGreaterThanOrEqual(2);
```

Requirements: the delay is derived from a known interval (not guessed), it follows a condition wait, and a comment says why. Prefer fake timers when you own the timer.

## Mistakes

| Mistake | Fix |
|---|---|
| Polling every 1 ms | 10-50 ms; CPU-starved runners make tight loops slower, not faster |
| No timeout | Always time out with a descriptive error; a hung suite is worse than a red one |
| Caching state before the loop | Call the getter inside the loop |
| Raising global test timeouts to "fix" flakiness | Hides the race; find the condition |
| `retries: 3` in CI config | Masks the bug; keep retries off for unit/integration, and treat any Playwright retry that passes as a flaky report to investigate |
| Waiting on a spinner to disappear | Wait for the content that should appear instead; spinners can flash before loading starts |

Adapted from obra/superpowers systematic-debugging condition-based-waiting (MIT).
