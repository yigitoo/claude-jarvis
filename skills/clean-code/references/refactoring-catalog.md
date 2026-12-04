# Refactoring catalog (TypeScript)

Part of `clean-code`. One entry per SOLID/DRY/KISS smell: how to spot it, a before/after, and the guardrails. Readability and type-level smells (nesting, flags, primitives, errors, misplaced logic, component variants, dead code) are in `readability-smells.md`. Apply only on green tests, one refactoring per step, tests after each step (`test-driven-development` REFACTOR). Behavior must not change; if it does, that is a new RED.

Reviewers tag findings with the principle in brackets, e.g. `[DRY]`.

---

## 1. Duplicated contract type [DRY]

**Spot it:** an `interface` or `type` in app code with the same name and fields as an API schema, DB model or event payload.

```ts
// BEFORE - frontend/src/api/projects.ts
interface Project { id: string; name: string; createdAt: string }   // hand-copied from the OpenAPI spec
export async function getProject(id: string): Promise<Project> { /* ... */ }
```

```ts
// AFTER - types generated from the contract (e.g. openapi-typescript), imported everywhere
import type { components } from '@acme/contracts';
export type Project = components['schemas']['Project'];

// or, when the schema lives in code (zod), infer instead of re-declaring
export const ProjectSchema = z.object({ id: z.string().uuid(), name: z.string().min(1), createdAt: z.string().datetime() });
export type Project = z.infer<typeof ProjectSchema>;
```

**Guardrails:** regenerate types in CI and fail on diff; never hand-edit generated files.

## 2. Duplicated constants, regexes and magic numbers [DRY]

```ts
// BEFORE - three files
if (password.length < 12) ...                       // auth/register.ts
const MIN = 12;                                     // auth/reset.ts
<input minLength={12} />                            // ui/PasswordField.tsx
setTimeout(refresh, 900000);                        // what unit? why?
```

```ts
// AFTER - packages/shared/src/auth.ts (imported by server and client)
export const PASSWORD_MIN_LENGTH = 12;
export const SESSION_REFRESH_MS = 15 * 60 * 1000;   // 15 minutes; units in the name

// usage
if (password.length < PASSWORD_MIN_LENGTH) ...
<input minLength={PASSWORD_MIN_LENGTH} />
setTimeout(refresh, SESSION_REFRESH_MS);
```

**Guardrails:** a constant used by one function can stay local; extract when a second module needs the same knowledge.

## 3. Fat handler / god function [SRP]

**Spot it:** a route handler, controller or React component that validates, talks to the DB, calls third parties, formats output and records metrics.

```ts
// BEFORE
app.post('/orders/:id/refund', async (req, res) => {
  const order = await db.order.findUnique({ where: { id: req.params.id } });
  if (!order) return res.status(404).end();
  if (order.userId !== req.user.id) return res.status(403).end();
  if (order.status !== 'paid') return res.status(409).json({ error: 'not refundable' });
  const r = await stripe.refunds.create({ payment_intent: order.paymentIntentId });
  await db.order.update({ where: { id: order.id }, data: { status: 'refunded', refundId: r.id } });
  await sendgrid.send({ to: order.email, templateId: 'refund' });
  res.json({ ok: true });
});
```

```ts
// AFTER - application service owns the use case; adapters own I/O; the route maps HTTP
export async function refundOrder(deps: RefundDeps, actor: Actor, orderId: OrderId): Promise<Result<Order, RefundError>> {
  const order = await deps.orders.byId(orderId);
  if (!order) return err({ kind: 'not-found' });
  if (!canRefund(actor, order)) return err({ kind: 'forbidden' });
  if (order.status !== 'paid') return err({ kind: 'not-refundable', status: order.status });
  const refund = await deps.payments.refund(order.paymentIntentId, { idempotencyKey: `refund:${order.id}` });
  const updated = await deps.orders.markRefunded(order.id, refund.id);
  await deps.notifications.refundIssued(updated);
  return ok(updated);
}

app.post('/orders/:id/refund', async (req, res) => {
  const result = await refundOrder(deps, req.user, OrderId.parse(req.params.id));
  return result.ok ? res.json(result.value) : sendProblem(res, toProblem(result.error));
});
```

**Guardrails:** extraction is a pure move first (tests still green), then improvements (idempotency key) as separate test-driven steps.

## 4. Repeated switch on the same kind [OCP]

**Spot it:** `switch (provider)` / `if (type === 'x')` chains on the same discriminator in several files; adding a variant means editing all of them.

```ts
// BEFORE - shipping.ts, labels.ts, tracking.ts each have this shape
function shippingCost(carrier: Carrier, kg: number) {
  switch (carrier) {
    case 'dhl': return 5 + kg * 1.2;
    case 'ups': return 4 + kg * 1.5;
    default: throw new Error('unknown carrier');
  }
}
```

```ts
// AFTER - one interface, one file per variant, one registry
export interface CarrierAdapter {
  readonly id: CarrierId;
  cost(kg: number): Money;
  createLabel(shipment: Shipment): Promise<Label>;
  trackingUrl(trackingNo: string): string;
}

// carriers/dhl.ts
export const dhl: CarrierAdapter = {
  id: 'dhl',
  cost: (kg) => Money.eur(500 + Math.round(kg * 120)),
  createLabel: (s) => dhlClient.label(s),
  trackingUrl: (n) => `https://www.dhl.com/track?id=${encodeURIComponent(n)}`,
};

// carriers/index.ts - adding a carrier = new file + one line here
export const carriers = new Map<CarrierId, CarrierAdapter>([dhl, ups].map((c) => [c.id, c]));
export function carrier(id: CarrierId): CarrierAdapter {
  const c = carriers.get(id);
  if (!c) throw new UnknownCarrierError(id);
  return c;
}
```

**Guardrails:** a single `switch` over a closed union with exhaustiveness checking (`const _: never = x`) is fine. The smell is the *repetition*.

## 5. Implementation that breaks its interface [LSP]

**Spot it:** methods that throw "not supported", return `null` where the interface promises a value, or have different error semantics.

```ts
// BEFORE
interface FileStore { read(key: string): Promise<Buffer>; write(key: string, data: Buffer): Promise<void>; list(prefix: string): Promise<string[]> }

class HttpReadOnlyStore implements FileStore {
  read(key: string) { return fetchBuffer(`${this.base}/${key}`); }
  write(): Promise<void> { throw new Error('not supported'); }   // callers of FileStore now crash at runtime
  list(): Promise<string[]> { return Promise.resolve([]); }       // silently lies
}
```

```ts
// AFTER - split the capability so the type says what is possible
interface ReadableStore { read(key: string): Promise<Buffer> }
interface WritableStore extends ReadableStore { write(key: string, data: Buffer): Promise<void>; list(prefix: string): Promise<string[]> }

class HttpReadOnlyStore implements ReadableStore { read(key: string) { return fetchBuffer(`${this.base}/${key}`); } }
class S3Store implements WritableStore { /* all methods, same error semantics: NotFoundError for missing keys */ }
```

**Guardrails:** write one shared contract test suite and run it against every implementation (`describe.each([s3Store, memoryStore])`).

## 6. Fat interface [ISP]

```ts
// BEFORE - every consumer depends on 14 methods; tests must fake them all
interface UserService { create(...); update(...); delete(...); findById(...); findByEmail(...); list(...);
  resetPassword(...); verifyEmail(...); exportCsv(...); /* ... */ }

async function sendWeeklyDigest(users: UserService) { const all = await users.list({ subscribed: true }); /* ... */ }
```

```ts
// AFTER - consumers declare the role they need
interface SubscribedUsers { listSubscribed(): Promise<User[]> }

async function sendWeeklyDigest(users: SubscribedUsers, mailer: DigestMailer) { /* ... */ }

// the concrete repository can implement many small roles
class PgUserRepository implements SubscribedUsers, UserLookup, UserWriter { /* ... */ }
```

## 7. I/O buried in domain logic [DIP]

**Spot it:** `fetch`, `fs`, `process.env`, `new Date()`, `Math.random()`, `crypto.randomUUID()`, a vendor or LLM SDK inside functions that hold business rules.

```ts
// BEFORE - untestable without network, real time and a real model
export async function scoreLead(leadId: string) {
  const lead = await (await fetch(`${process.env.CRM_URL}/leads/${leadId}`)).json();
  const ageDays = (Date.now() - Date.parse(lead.createdAt)) / 86_400_000;
  const summary = await openai.chat.completions.create({ model: 'gpt-x', messages: [/* ... */] });
  return ageDays < 7 && summary.choices[0].message.content!.includes('enterprise') ? 'hot' : 'cold';
}
```

```ts
// AFTER - ports defined by the domain, adapters injected at the composition root
export interface LeadSource { get(id: LeadId): Promise<Lead> }
export interface Clock { now(): Date }
export interface LeadClassifier { segment(lead: Lead): Promise<'enterprise' | 'smb' | 'unknown'> }

export async function scoreLead(deps: { leads: LeadSource; clock: Clock; classifier: LeadClassifier }, id: LeadId) {
  const lead = await deps.leads.get(id);
  const isFresh = deps.clock.now().getTime() - lead.createdAt.getTime() < 7 * DAY_MS;
  const segment = await deps.classifier.segment(lead);
  return isFresh && segment === 'enterprise' ? 'hot' : 'cold';
}

// composition root (main.ts) wires CrmLeadSource, systemClock, LlmLeadClassifier
```

**Guardrails:** inject at the boundary, not everywhere - pure helpers (formatting, math) need no interfaces. Config is read once at startup and passed in, not read from `process.env` deep inside.

## 8. Speculative generality [KISS/YAGNI]

```ts
// BEFORE - one exporter, built as a framework
abstract class BaseExporter<TIn, TOut, TOpts extends ExportOptions = ExportOptions> { /* hooks, plugins, lifecycle */ }
class CsvExporter extends BaseExporter<Row, string, CsvOptions> { /* the only subclass */ }
export function exportRows(rows: Row[], opts: { format?: 'csv'; delimiter?: string; quoteAll?: boolean; bom?: boolean } = {}) { /* options nobody passes */ }
```

```ts
// AFTER - what the acceptance criteria need
export function toCsv(rows: Row[]): string {
  const header = CSV_COLUMNS.join(',');
  const lines = rows.map((r) => CSV_COLUMNS.map((c) => csvEscape(String(r[c] ?? ''))).join(','));
  return [header, ...lines].join('\n');
}
```

**Guardrails:** grep for callers of each option before deleting; keep extension points that a written plan or a second implementation needs now.

---

## Safe refactoring moves (in order of risk)

1. Rename (editor/LSP rename, not find-replace).
2. Extract variable / constant / function.
3. Move function or file (update imports with the tooling).
4. Introduce parameter / inject dependency.
5. Replace conditional with polymorphism / registry.
6. Split module / change interface (needs contract tests on all implementations).

Commit each coherent step separately with `refactor(<scope>): ...` so reviewers and `git bisect` can follow (`git-workflow`).
