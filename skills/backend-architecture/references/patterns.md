# Backend Architecture Patterns - Code Examples

Examples are TypeScript + PostgreSQL; the shapes port directly to Go, Python, Kotlin or Elixir. Adapt names to the project; follow its existing conventions first.

## 1. Modular monolith layout

```
src/
  modules/
    billing/
      index.ts            # PUBLIC interface: the only file other modules import
      api/routes.ts       # HTTP handlers (thin)
      domain/             # entities, invariants, pure logic
      infra/repo.ts       # SQL for billing.* tables only
      events.ts           # events this module emits
    projects/
      index.ts
      ...
  shared/                 # kernel: ids, money, time, errors, logger
  platform/               # db pool, outbox relay, queue, telemetry, config
```

Rules:
- `modules/a/**` may import `modules/b/index.ts` and `shared/**`, never `modules/b/domain|infra/**`.
- Each module owns a Postgres schema (`CREATE SCHEMA billing;`). Cross-module reads go through the owner's interface or a read model it publishes.

Enforce with dependency-cruiser (`.dependency-cruiser.cjs`):

```js
module.exports = {
  forbidden: [
    {
      name: "no-module-internals",
      severity: "error",
      from: { path: "^src/modules/([^/]+)/" },
      to: {
        path: "^src/modules/([^/]+)/(?!index\\.ts$)",
        pathNot: "^src/modules/$1/",   // own module is fine
      },
    },
  ],
};
```

Run it in CI (`npx depcruise src --config`). Go gets this for free with `internal/`; JVM uses ArchUnit; Python uses import-linter contracts.

## 2. Thin handler

```ts
app.post("/invoices/:invoiceId/refunds", async (req, reply) => {
  const input = RefundInput.parse(req.body);                        // 1 validate (Zod)
  const actor = requireActor(req);                                  // 2 authenticate
  const invoice = await billing.getInvoice(actor, req.params.invoiceId); // scoped load -> 404 if not visible
  authorize(actor, "invoice:refund", invoice);                      // 3 authorize (central policy)
  const refund = await billing.refund(actor, invoice, input, req.headers["idempotency-key"]); // 4 domain + persist + outbox
  return reply.code(201).header("Location", `/refunds/${refund.id}`).send(toRefundDto(refund)); // 5 respond
});
```

The handler never contains SQL, never calls third parties, and never decides business rules.

## 3. Transactional outbox

Schema:

```sql
CREATE TABLE platform.outbox (
  id           uuid PRIMARY KEY,
  topic        text NOT NULL,
  payload      jsonb NOT NULL,
  trace_parent text,                       -- W3C traceparent to continue the trace
  created_at   timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz,
  attempts     int NOT NULL DEFAULT 0
);
CREATE INDEX outbox_unpublished ON platform.outbox (created_at) WHERE published_at IS NULL;
```

Write side (same transaction as the state change):

```ts
export async function markPaid(tx: Tx, orderId: string) {
  const rows = await tx.execute(sql`
    UPDATE billing.orders SET status = 'paid', updated_at = now()
    WHERE id = ${orderId} AND status = 'pending' RETURNING id`);
  if (rows.length === 0) throw new ConflictError("order-not-pending");
  await tx.execute(sql`
    INSERT INTO platform.outbox (id, topic, payload, trace_parent)
    VALUES (${randomUUID()}, 'order.paid', ${JSON.stringify({ orderId })}, ${currentTraceParent()})`);
}
```

Relay (poller; several instances can run safely thanks to `SKIP LOCKED`):

```ts
export async function relayOnce(db: Db, publish: (topic: string, msg: object, id: string) => Promise<void>) {
  await db.transaction(async (tx) => {
    const batch = await tx.execute(sql`
      SELECT id, topic, payload, trace_parent FROM platform.outbox
      WHERE published_at IS NULL
      ORDER BY created_at
      LIMIT 100
      FOR UPDATE SKIP LOCKED`);
    for (const row of batch) {
      await publish(row.topic, { ...row.payload, traceParent: row.trace_parent }, row.id); // id = dedupe key
      await tx.execute(sql`UPDATE platform.outbox SET published_at = now() WHERE id = ${row.id}`);
    }
  });
}
```

Notes:
- If `publish` succeeds and the commit fails, the row is published again: that is why consumers dedupe.
- If the queue is the same Postgres (pg-boss, Graphile Worker, river), enqueue the job **inside the business transaction** instead - you get atomicity without a relay.
- Purge published rows on a schedule (`DELETE ... WHERE published_at < now() - interval '7 days'`).
- CDC (Debezium reading the WAL) replaces the poller at high volume.

## 4. Idempotent consumer (inbox)

```sql
CREATE TABLE platform.inbox (
  consumer   text NOT NULL,
  message_id uuid NOT NULL,
  processed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (consumer, message_id)
);
```

```ts
export async function handleOnce(db: Db, consumer: string, messageId: string, work: (tx: Tx) => Promise<void>) {
  await db.transaction(async (tx) => {
    const inserted = await tx.execute(sql`
      INSERT INTO platform.inbox (consumer, message_id) VALUES (${consumer}, ${messageId})
      ON CONFLICT DO NOTHING RETURNING message_id`);
    if (inserted.length === 0) return;   // duplicate delivery: already processed
    await work(tx);                      // DB effects commit together with the inbox row
  });
}
```

For effects outside the DB (email, payment), pass `messageId` as the provider's idempotency key; the inbox alone cannot make an external call exactly-once.

## 5. Cache-aside with request coalescing and jittered TTL

```ts
const inflight = new Map<string, Promise<unknown>>();

export async function cached<T>(key: string, ttlSec: number, load: () => Promise<T>): Promise<T> {
  try {
    const hit = await redis.get(key);
    if (hit !== null) return JSON.parse(hit) as T;
  } catch (err) {
    log.warn({ err, key }, "cache read failed; falling back to source"); // degrade, don't fail
    return load();
  }
  const existing = inflight.get(key);
  if (existing) return existing as Promise<T>;           // coalesce concurrent misses in this instance
  const p = (async () => {
    const value = await load();
    const jitter = Math.floor(Math.random() * ttlSec * 0.1);
    redis.set(key, JSON.stringify(value), "EX", ttlSec + jitter).catch(() => {});
    return value;
  })().finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

// Key includes tenant and every input that changes the result:
const key = `t:${tenantId}:project:v2:${projectId}`;
// Invalidate on write (ideally from the outbox event, so it also runs if the writer crashes):
await redis.del(key);
```

## 6. Saga (orchestrated, with compensations)

Use when one business process spans services or external systems that cannot share a transaction.

```ts
type Step = { name: string; run: () => Promise<void>; compensate: () => Promise<void> };

export async function runSaga(sagaId: string, steps: Step[]) {
  const done: Step[] = [];
  for (const step of steps) {
    try {
      await step.run();                 // each run is idempotent, keyed by sagaId + step.name
      await recordStep(sagaId, step.name, "done");
      done.push(step);
    } catch (err) {
      await recordStep(sagaId, step.name, "failed");
      for (const s of done.reverse()) await s.compensate(); // compensations idempotent too
      throw err;
    }
  }
}

// Example: reserve stock -> charge card -> create shipment
// compensate: release stock <- refund charge <- cancel shipment
```

Persist saga state so a crash resumes instead of restarting. Beyond a few steps or long waits (days), use a workflow engine (Temporal or similar) rather than hand-rolled state.

## 7. Outbound call with timeout and limited retry

```ts
export async function callProvider<T>(url: string, body: unknown, idemKey: string): Promise<T> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": idemKey },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(2000),           // from the caller's latency budget
    }).catch((e) => e as Error);
    if (!(res instanceof Error) && res.ok) return (await res.json()) as T;
    const retryable = res instanceof Error || [429, 502, 503, 504].includes(res.status);
    if (!retryable || attempt === 2) throw new UpstreamError(url, res);
    const base = 200 * 2 ** attempt;
    await sleep(Math.random() * Math.min(5000, base)); // full jitter
  }
  throw new Error("unreachable");
}
```

Circuit breakers, bulkheads and retry budgets: `scalability` skill, `references/resilience-patterns.md`.

## 8. Graceful shutdown

```ts
process.on("SIGTERM", async () => {
  ready = false;                    // /readyz returns 503 -> load balancer drains
  await sleep(5000);                // let the LB notice
  await server.close();             // stop accepting, finish in-flight
  await worker.stop({ graceful: true }); // finish current jobs, take no new ones
  await db.end();
  process.exit(0);
});
```

## 9. ADR example

```markdown
# ADR-0007: Use a Postgres-backed job queue (pg-boss) for background work

Status: accepted (2026-11-20)

## Context
PDF generation and email sending must not run on the request path. Expected volume:
~2k jobs/day at launch, peaks of ~5 jobs/s during month-end. One team, one deployable,
PostgreSQL already in place. No broker is operated today.

## Decision
Use pg-boss on the existing database. Jobs are enqueued inside the business transaction
(no outbox relay needed). Workers run in the same image with a WORKER=1 flag.

## Consequences
+ Atomic enqueue with state changes; no new infrastructure; one backup covers jobs.
- Job throughput shares DB capacity; very high volumes would need a broker.
- Revisit if: sustained > 200 jobs/s, queue age p95 > 60 s for a week, or a second
  consumer outside this codebase needs the events.
```
