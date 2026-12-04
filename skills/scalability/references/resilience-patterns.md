# Resilience Patterns - Code

TypeScript examples, dependency-free where possible. In production prefer a maintained library for your stack (e.g. cockatiel or opossum for Node, resilience4j for JVM, tenacity for Python retries, gobreaker for Go) - but you must still choose the parameters below deliberately.

## 1. Deadlines and timeouts

Every remote call gets a timeout derived from the caller's remaining budget, not a library default.

```ts
export class Deadline {
  constructor(private readonly at: number) {}
  static in(ms: number) { return new Deadline(Date.now() + ms); }
  remaining() { return Math.max(0, this.at - Date.now()); }
  signal(capMs = Infinity) { return AbortSignal.timeout(Math.max(1, Math.min(this.remaining(), capMs))); }
}

// request handler: SLO p99 800 ms -> give the whole operation 700 ms
const dl = Deadline.in(700);
const user = await fetchProfile(id, { signal: dl.signal(200) });   // this dependency never gets more than 200 ms
const recs = await fetchRecs(id, { signal: dl.signal() });          // whatever remains
```

Propagate the deadline to downstream services (e.g. a `x-request-deadline` header with an absolute timestamp or gRPC deadlines) so they stop working on requests nobody waits for. Also set DB `statement_timeout` per role or per transaction.

## 2. Retry with exponential backoff and full jitter

```ts
type RetryOpts = { attempts: number; baseMs: number; capMs: number; retryable: (e: unknown) => boolean; budget?: RetryBudget };

export async function retry<T>(fn: (attempt: number) => Promise<T>, o: RetryOpts): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      const v = await fn(attempt);
      o.budget?.recordSuccess();
      return v;
    } catch (e) {
      const last = attempt + 1 >= o.attempts;
      if (last || !o.retryable(e) || (o.budget && !o.budget.canRetry())) throw e;
      const retryAfterMs = retryAfterFrom(e);                         // honor Retry-After when present
      const backoff = Math.random() * Math.min(o.capMs, o.baseMs * 2 ** attempt); // full jitter
      await sleep(Math.max(backoff, retryAfterMs ?? 0));
    }
  }
}

export const isRetryableHttp = (e: unknown) =>
  e instanceof TimeoutError || e instanceof ConnectionResetError ||
  (e instanceof HttpError && [408, 429, 502, 503, 504].includes(e.status));
```

Rules:
- Only idempotent operations, or with an idempotency key the server honors.
- 2-3 attempts at one layer only. If the client SDK retries, do not also retry around it.
- Never retry 4xx other than 408/429.

## 3. Retry budget

Caps retries as a share of successful traffic so retries cannot multiply load during an outage.

```ts
export class RetryBudget {
  private tokens: number;
  constructor(private readonly ratio = 0.1, private readonly max = 100) { this.tokens = max; }
  recordSuccess() { this.tokens = Math.min(this.max, this.tokens + this.ratio); } // each success earns 0.1 retry
  canRetry() { if (this.tokens >= 1) { this.tokens -= 1; return true; } return false; }
}
```

## 4. Circuit breaker

```ts
type State = "closed" | "open" | "half-open";

export class CircuitBreaker {
  private state: State = "closed";
  private failures = 0;
  private openedAt = 0;
  private probing = false;
  constructor(private readonly name: string, private readonly threshold = 5, private readonly coolDownMs = 10_000) {}

  async exec<T>(fn: () => Promise<T>, fallback?: () => Promise<T>): Promise<T> {
    if (this.state === "open") {
      if (Date.now() - this.openedAt < this.coolDownMs) return this.reject(fallback);
      this.state = "half-open";
    }
    if (this.state === "half-open") {
      if (this.probing) return this.reject(fallback);       // only one probe at a time
      this.probing = true;
    }
    try {
      const v = await fn();
      this.failures = 0; this.state = "closed"; this.probing = false;
      return v;
    } catch (e) {
      this.probing = false;
      if (++this.failures >= this.threshold || this.state === "half-open") {
        this.state = "open"; this.openedAt = Date.now();
        metrics.counter("circuit_open_total", { dep: this.name }).inc();
      }
      if (fallback) return fallback();
      throw e;
    }
  }
  private reject<T>(fallback?: () => Promise<T>): Promise<T> {
    return fallback ? fallback() : Promise.reject(new CircuitOpenError(this.name));
  }
}

const taxApi = new CircuitBreaker("tax-api", 5, 15_000);
const rate = await taxApi.exec(() => fetchTaxRate(region, { signal: dl.signal(300) }), () => cachedTaxRate(region));
```

Production breakers usually use a failure **rate** over a sliding window (e.g. 50% of the last 20 calls) rather than a consecutive count; libraries implement this. Export breaker state as a metric and alert when a breaker stays open.

## 5. Bulkhead (concurrency limit per dependency)

```ts
export class Bulkhead {
  private active = 0;
  private queue: Array<() => void> = [];
  constructor(private readonly maxConcurrent: number, private readonly maxQueue: number) {}
  async run<T>(fn: () => Promise<T>): Promise<T> {
    if (this.active >= this.maxConcurrent) {
      if (this.queue.length >= this.maxQueue) throw new BulkheadFullError();   // shed instead of piling up
      await new Promise<void>((res) => this.queue.push(res));
    }
    this.active++;
    try { return await fn(); }
    finally { this.active--; this.queue.shift()?.(); }
  }
}

const pdfProvider = new Bulkhead(8, 16);     // slow provider cannot consume every socket/thread
const emailProvider = new Bulkhead(20, 100);
```

Also separate DB pools for request traffic and background jobs, so a job storm cannot starve user requests.

## 6. Load shedding

Reject early and cheaply when saturated, prioritizing critical traffic.

```ts
let inFlight = 0;
const LIMIT = Number(process.env.MAX_IN_FLIGHT ?? 200);           // from load test: knee of the latency curve
const CRITICAL = [/^\/auth\//, /^\/checkout\//];

app.addHook("onRequest", async (req, reply) => {
  const critical = CRITICAL.some((r) => r.test(req.url));
  const limit = critical ? LIMIT : Math.floor(LIMIT * 0.8);       // non-critical traffic shed first
  if (inFlight >= limit) {
    metrics.counter("shed_total", { critical: String(critical) }).inc();
    return reply.code(503).header("Retry-After", "2").type("application/problem+json")
      .send({ type: "https://api.example.com/problems/overloaded", title: "Service is busy, retry shortly.", status: 503 });
  }
  inFlight++;
  reply.raw.once("close", () => { inFlight--; });
});
```

Adaptive variants use queue time or latency (e.g. reject when p99 queueing delay exceeds a target) instead of a fixed count.

## 7. Distributed rate limiter (token bucket in Redis)

```ts
// Atomic token bucket via Lua; key per identity, e.g. rl:tenant:<id>:search
const TOKEN_BUCKET = `
local key, cap, rate, now, cost = KEYS[1], tonumber(ARGV[1]), tonumber(ARGV[2]), tonumber(ARGV[3]), tonumber(ARGV[4])
local b = redis.call('HMGET', key, 't', 'ts')
local tokens = tonumber(b[1]) or cap
local ts = tonumber(b[2]) or now
tokens = math.min(cap, tokens + (now - ts) / 1000 * rate)
local allowed = tokens >= cost
if allowed then tokens = tokens - cost end
redis.call('HSET', key, 't', tokens, 'ts', now)
redis.call('PEXPIRE', key, math.ceil(cap / rate * 1000) + 1000)
return { allowed and 1 or 0, tokens }`;

export async function take(key: string, capacity: number, perSec: number, cost = 1) {
  const [ok, left] = (await redis.eval(TOKEN_BUCKET, 1, key, capacity, perSec, Date.now(), cost)) as [number, number];
  return { allowed: ok === 1, remaining: Math.floor(left), retryAfterSec: ok ? 0 : Math.ceil((cost - left) / perSec) };
}
```

On deny: `429` + `Retry-After` + problem details (`api-design`). Decide fail-open vs fail-closed when Redis is down: fail-open for general API limits (availability), fail-closed (or a strict local fallback limit) for login and other abuse-sensitive endpoints.

## 8. Hedged requests (idempotent reads only)

```ts
export async function hedged<T>(call: (signal: AbortSignal) => Promise<T>, hedgeAfterMs: number): Promise<T> {
  const a = new AbortController(), b = new AbortController();
  const first = call(a.signal);
  const second = sleep(hedgeAfterMs).then(() => call(b.signal));
  const winner = await Promise.any([first, second]);
  a.abort(); b.abort();
  return winner;
}
// hedgeAfterMs ~ p95 of the dependency: at most ~5% extra load, cuts the tail
```

Never hedge writes. Count hedges against the retry budget.

## 9. Fallback catalogue (agree with the PM)

| Dependency fails | Fallback | User sees |
|---|---|---|
| Recommendations | Empty section or popular items (cached) | Page without personalization |
| Tax/FX rate API | Last known rate (cached, max age 24 h), flag for reconciliation | Normal checkout |
| Search engine | Postgres full-text on a reduced field set | Slower, simpler search |
| Email provider | Queue and retry for hours; DLQ alert | Email arrives later |
| LLM provider | Fallback model, or feature disabled with a clear message | "Assistant unavailable, try later" |
| Payment provider | No fallback - fail clearly; never mark paid | Error with retry guidance |

## 10. Testing resilience

- Unit-test each policy (breaker opens after N failures, closes after a successful probe; retry respects the cap and `Retry-After`).
- Fault injection in staging: add latency and errors to a dependency (toxiproxy, service-mesh fault injection, or a feature-flagged fake) and run the average-load test; SLOs should hold or degrade as designed.
- Game day before big launches: kill a worker, make the cache unavailable, make a third party return 503 - watch alerts fire and fallbacks engage (`operations-sre`).
