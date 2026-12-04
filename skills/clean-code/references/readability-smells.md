# Readability and type smells (TypeScript)

Part of `clean-code`. Load during the REFACTOR step or a clean-code review when code is correct but hard to read or easy to misuse. SOLID/DRY smells are in `refactoring-catalog.md`. Same rules: green tests first, one move per step, behavior unchanged.

## 9. Deep nesting [readability]

```ts
// BEFORE
function applyCoupon(cart: Cart, code: string) {
  if (cart.items.length > 0) {
    const coupon = coupons.get(code);
    if (coupon) {
      if (!coupon.expired) {
        if (cart.total >= coupon.minTotal) {
          return { ...cart, discount: coupon.amount };
        } else { throw new Error('min total'); }
      } else { throw new Error('expired'); }
    } else { throw new Error('unknown'); }
  }
  return cart;
}
```

```ts
// AFTER - guard clauses, typed errors, happy path last and flat
function applyCoupon(cart: Cart, code: string, now: Date): Cart {
  if (cart.items.length === 0) return cart;
  const coupon = coupons.get(code);
  if (!coupon) throw new CouponError('unknown', code);
  if (coupon.expiresAt <= now) throw new CouponError('expired', code);
  if (cart.total.lessThan(coupon.minTotal)) throw new CouponError('below-minimum', code);
  return { ...cart, discount: coupon.amount };
}
```

## 10. Boolean flag parameter [readability, SRP]

```ts
// BEFORE - what does `true` mean at the call site?
sendEmail(user, template, true, false);
```

```ts
// AFTER - split by intent, or name the options
sendTransactionalEmail(user, template);
sendMarketingEmail(user, template, { respectUnsubscribe: true });
// or
sendEmail(user, template, { priority: 'high', trackOpens: false });
```

## 11. Primitive obsession [types]

**Spot it:** IDs, money, emails, durations passed as bare `string`/`number`; arguments swapped silently.

```ts
// BEFORE
function transfer(fromId: string, toId: string, amount: number) { /* is amount euros or cents? */ }
transfer(order.userId, order.id, 19.99);      // wrong ID type and float money compile fine
```

```ts
// AFTER - branded IDs and a money value object
type Brand<T, B extends string> = T & { readonly __brand: B };
export type AccountId = Brand<string, 'AccountId'>;
export const AccountId = (s: string) => s as AccountId;           // only after validation at the boundary

export class Money {
  private constructor(readonly minor: bigint, readonly currency: 'EUR' | 'USD') {}
  static of(minor: bigint, currency: 'EUR' | 'USD') { return new Money(minor, currency); }
  add(o: Money) { assertSameCurrency(this, o); return new Money(this.minor + o.minor, this.currency); }
}

function transfer(from: AccountId, to: AccountId, amount: Money) { /* ... */ }
```

## 12. Swallowed or stringly errors [readability, correctness]

```ts
// BEFORE
try { await charge(order); } catch (e) { console.log(e); }        // caller believes it succeeded
if (result === 'ERR_LIMIT') ...                                    // magic strings for errors
```

```ts
// AFTER - typed errors the caller must handle; context preserved
export type ChargeError =
  | { kind: 'card-declined'; declineCode: string }
  | { kind: 'provider-unavailable'; retryAfterMs?: number };

export async function charge(order: Order): Promise<Result<Receipt, ChargeError>> { /* ... */ }

const r = await charge(order);
if (!r.ok) {
  switch (r.error.kind) {
    case 'card-declined': return problem(402, 'card-declined', r.error.declineCode);
    case 'provider-unavailable': return problem(503, 'payments-unavailable');
    default: { const _exhaustive: never = r.error; throw _exhaustive; }
  }
}
// unexpected exceptions still propagate - with cause: new Error('charge failed', { cause: e })
```

## 13. Feature envy / misplaced logic [SRP]

**Spot it:** a function that reads five fields of another object to compute something about it.

```ts
// BEFORE - in a React component
const isOverdue = invoice.status !== 'paid' && invoice.dueAt < new Date() && !invoice.disputed;
```

```ts
// AFTER - the rule lives with the data it is about (domain module), tested once
export function isOverdue(invoice: Invoice, now: Date): boolean {
  return invoice.status !== 'paid' && !invoice.disputed && invoice.dueAt < now;
}
```

## 14. Copy-paste component variants [DRY, frontend]

```tsx
// BEFORE - PrimaryButton.tsx, DangerButton.tsx, GhostButton.tsx: 90% identical, drifting focus styles
```

```tsx
// AFTER - one component, variants as data (e.g. cva), tokens not literals
const button = cva('inline-flex items-center gap-2 rounded-md text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50', {
  variants: { variant: { primary: 'bg-primary text-primary-foreground', danger: 'bg-destructive text-destructive-foreground', ghost: 'hover:bg-accent' } },
  defaultVariants: { variant: 'primary' },
});
export function Button({ variant, className, ...props }: ButtonProps) {
  return <button className={cn(button({ variant }), className)} {...props} />;
}
```

## 15. Dead code and commented-out code

Delete it. Git remembers. Before deleting an exported symbol, confirm no callers (`grep -rn "symbolName" src packages`, the type checker after removal, and for public APIs the consumers list).

---

## Naming quick rules

| Instead of | Write | Why |
|---|---|---|
| `data`, `info`, `obj`, `tmp`, `res2` | `invoice`, `refundResponse` | Name the concept, not the container |
| `flag`, `check` | `isExpired`, `hasAccess`, `shouldRetry` | Booleans read as questions |
| `handle()`, `process()`, `doStuff()` | `chargeOrder()`, `parseCsvRow()` | Verbs that say what changes |
| `timeout = 30` | `timeoutMs = 30_000` | Units in the name |
| `getUser()` that also creates one | `getOrCreateUser()` | No hidden side effects behind query-like names |
| `IUserService`, `UserServiceImpl` | `UserDirectory`, `PgUserDirectory` | Name roles and implementations by what they are |

## Function shape quick rules

- One level of abstraction per function: orchestration functions call steps; step functions do one thing.
- Parameters: up to three positional; beyond that, a named options object.
- Return early on invalid states; keep the happy path unindented and last.
- Command/query separation: a function either changes state or returns information, not both (unless the name says so).
- Pure where possible: given the same inputs, same outputs; push I/O to the edges.
