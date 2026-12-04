# Review lenses - per-lens checklists

Part of `code-review`. Read the sections for the lenses selected for this diff. Each item is a question to answer against the diff; a "no" is a candidate finding that still has to pass the evidence gate (exact `path:line`, re-read, reachable trigger, defenses checked) before it can be Critical.

Tag each finding with its lens, e.g. `[security]`, and for clean-code findings with the principle (`DRY`, `SRP`, `OCP`, `LSP`, `ISP`, `DIP`, `KISS`).

---

## 1. Correctness & concurrency (always)

Logic
- [ ] Null / undefined / empty string / empty list / zero / negative handled on every new path?
- [ ] Boundaries right: `<` vs `<=`, inclusive/exclusive ranges, off-by-one in pagination and slicing?
- [ ] Every `if` has a sensible `else` (or an early return); no fall-through in `switch` unless intended?
- [ ] Error paths: errors propagated with context, not swallowed (`catch {}`, `catch (e) { log(e) }` then continue, `.catch(() => null)`)?
- [ ] Async: every promise awaited or deliberately detached with error handling; no `forEach(async ...)`?
- [ ] Integer/float: money in integer minor units or decimal types, never binary floats; division by zero; overflow on counters?
- [ ] Time: timezones explicit (store UTC, compute in the user's/account's zone); DST, month-end, leap day; clock injected?
- [ ] Strings: unicode (grapheme vs code unit), case-insensitive comparisons with locale awareness where needed, trimming?

State and concurrency
- [ ] Read-check-write sequences (check balance, then debit) atomic - transaction with the right isolation, `SELECT ... FOR UPDATE`, or a conditional `UPDATE ... WHERE version = ?`?
- [ ] Status transitions atomic and validated (`UPDATE ... SET status='paid' WHERE id=? AND status='pending'` and check rows affected)?
- [ ] Find-or-create protected by a unique index plus conflict handling (`ON CONFLICT`), not just an application check?
- [ ] Retried operations idempotent (idempotency keys for payments, emails, webhooks; dedupe on consumer side)?
- [ ] New enum value / status / event type handled by every consumer (grep for the type and each `switch`)?
- [ ] Shared mutable state (module singletons, caches) safe under concurrent requests?
- [ ] Locks always released (finally), ordered consistently, with timeouts?
- [ ] Cache invalidation defined for every write that affects cached data?

## 2. Tests (always)

- [ ] Every new behavior and acceptance criterion has a test that asserts the outcome (not a mock call)?
- [ ] Error and edge cases from the criteria covered (invalid input, unauthorized, other tenant, empty, max)?
- [ ] Each test can fail: name the production change that breaks it. Mirror assertions, change detectors, crash-only tests are findings.
- [ ] Mocks only at real boundaries; fixtures mirror real payloads fully?
- [ ] No sleeps, real network, real clock, shared state, order dependence?
- [ ] Bug fixes include a regression test, and the report shows RED before / GREEN after?
- [ ] No `skip` / `only` / retries added; output free of new warnings?
- [ ] Evidence in the report is fresh, full-suite, and matches the final commit?

Reference: `test-driven-development` `references/testing-anti-patterns.md`.

## 3. Clean code (always for source code)

- [ ] DRY: wire types imported from the contract/schema package, not re-declared; constants, regexes, URLs, event names defined once?
- [ ] SRP: route handlers thin (parse -> service -> map); no handler doing SQL + email + metrics?
- [ ] OCP: no third `switch` on the same kind - registry or polymorphism instead?
- [ ] LSP: every implementation honors the full interface (no "not supported" throws, same error semantics)?
- [ ] ISP: no fat interfaces where callers use two methods?
- [ ] DIP: no `fetch`, `fs`, `Date.now()`, vendor SDK or LLM client deep in domain logic?
- [ ] KISS/YAGNI: no abstraction with one implementation and no second in sight; no config nobody sets?
- [ ] Files under ~300 lines, functions under ~40 lines, nesting depth <= 3 (or a stated reason)?
- [ ] Names say intent; no `any` / unchecked casts; no commented-out code; no TODO without a follow-up?

Reference: `clean-code` and its `references/refactoring-catalog.md`.

## 4. Security

Map findings to `security-hardening` (OWASP Top 10 / ASVS) and, for new surfaces, `threat-modeling`.

Access control
- [ ] Every new endpoint/action checks authentication and authorization server-side?
- [ ] Object-level checks: the record belongs to the caller's user/tenant (`WHERE id=? AND tenant_id=?`), not just "user is logged in"? (IDOR / BOLA)
- [ ] Role changes, invites, admin actions guarded; no mass assignment of `role`, `tenantId`, `isAdmin` from request bodies?

Injection and output
- [ ] SQL built with parameters/query builder, never string concatenation of input?
- [ ] No shell commands built from input (`exec(\`git ${x}\`)`); use argument arrays?
- [ ] No raw HTML rendering of user/LLM content (`dangerouslySetInnerHTML`, `v-html`, `innerHTML`) without sanitization?
- [ ] Template injection, path traversal (`../` in file names), unsafe deserialization, prototype pollution (`Object.assign` from input)?

Server-side requests and files
- [ ] User- or LLM-supplied URLs fetched server-side validated against an allowlist; private IP ranges and metadata endpoints blocked (SSRF)?
- [ ] Uploads: type checked by content, size limits, stored outside the web root or in object storage with random names?

Secrets and data
- [ ] No secrets, tokens or keys in code, tests, fixtures, logs, error messages or client bundles?
- [ ] PII not logged; minimal fields returned (no password hashes, internal flags in responses)?
- [ ] Crypto: no homemade crypto; passwords with argon2id/bcrypt/scrypt; tokens from a CSPRNG; constant-time comparison for secrets?
- [ ] Sessions/cookies: `HttpOnly`, `Secure`, `SameSite`; CSRF protection for cookie-authenticated state changes?

Dependencies and AI
- [ ] New dependencies justified, maintained, license-compatible; lockfile updated; audit clean?
- [ ] LLM output treated as untrusted input: validated before writes, never executed, tool calls scoped (prompt injection)?
- [ ] Rate limits on auth, expensive and LLM-backed endpoints?

## 5. Data & migrations

Reference: `data-modeling`.

- [ ] Migration reversible, or the irreversible step explicitly approved and backed up?
- [ ] Expand/contract order safe during deploy: old code runs against the new schema and new code against the old one (add column nullable -> backfill -> enforce -> remove old)?
- [ ] `NOT NULL` added only after backfill (or with a default that does not rewrite the table on your DB version)?
- [ ] Long locks avoided on big tables: `CREATE INDEX CONCURRENTLY` (Postgres; not inside a transaction), batched backfills, no table rewrites in peak hours?
- [ ] New queries have supporting indexes; foreign keys indexed?
- [ ] Constraints enforce invariants in the DB (unique, check, FK), not only in code?
- [ ] Backfills idempotent, resumable, batched, and tested on production-like volume?
- [ ] No data loss: renames done as add + copy + switch + drop, not drop + add?
- [ ] Bulk writes bypassing model validation re-validate or are justified?

## 6. API contract

Reference: `api-design`, contract in `docs/superskill/contracts/`.

- [ ] Paths, methods, field names, types, nullability and status codes match the contract exactly?
- [ ] Error bodies follow the contract (RFC 9457 `application/problem+json` with stable `type` URIs, if specified)?
- [ ] Breaking change (removed/renamed field, narrowed type, new required input, changed semantics) versioned or explicitly approved?
- [ ] Pagination per contract (cursor/limit, max page size enforced); list endpoints bounded?
- [ ] Idempotency-Key honored where the contract requires it; retries safe?
- [ ] Validation errors return 4xx with field details, never 500?
- [ ] Events/webhooks: schema matches, versioned, consumers tolerant of unknown fields?
- [ ] CLIs: non-zero exit code on failure; machine-readable output stable?
- [ ] Frontend mocks/types regenerated from the contract, not hand-edited?

## 7. Performance

Reference: `performance-optimization`.

- [ ] No N+1: queries inside loops or per-item lazy loads in list endpoints?
- [ ] Every list query bounded (`LIMIT`, pagination) and filtered by an indexed column?
- [ ] No `SELECT *` / whole-object serialization on hot paths with large rows?
- [ ] No O(n^2) work on user-sized collections (nested `find` in `map`; use a `Map`)?
- [ ] Independent remote calls in parallel (`Promise.all`) or batched; timeouts set on every outbound call?
- [ ] Slow work (email, image processing, webhooks, LLM calls) off the request path where the PRD allows?
- [ ] Frontend: new dependency's bundle cost checked; heavy components lazy-loaded; no request waterfalls; images sized; LCP image not lazy; no layout shift from late content?
- [ ] React: no new object/array/function props causing re-renders of large lists; lists virtualized past a few hundred rows?
- [ ] Claims of "faster" backed by before/after numbers?

## 8. UX & accessibility (any UI change)

References: `frontend-architecture`, `ui-taste`, `mobile-and-pwa`, copy deck from `copywriting`.

States and flows
- [ ] Loading, empty, error, success, partial and offline states all designed and implemented?
- [ ] Destructive actions confirmed or undoable; double submit prevented; optimistic updates roll back on error?
- [ ] Error messages say what happened and what to do; no raw exception text?
- [ ] Copy matches the copy deck keys exactly; no placeholder text?

Accessibility (WCAG 2.2 AA)
- [ ] Interactive elements are real buttons/links/inputs (or have correct roles and keyboard handlers)?
- [ ] Every control has an accessible name; inputs have associated labels; icons-only buttons have `aria-label`?
- [ ] Keyboard: reachable in a logical order, visible focus, focus not obscured by sticky headers (2.4.11), no traps, Escape closes dialogs, focus returns to the trigger?
- [ ] Contrast >= 4.5:1 for text, >= 3:1 for large text and UI components?
- [ ] Target size at least 24x24 CSS px or adequate spacing (2.5.8)?
- [ ] Dynamic messages announced (live regions for toasts/errors); `prefers-reduced-motion` respected?
- [ ] Dragging interactions have a single-pointer alternative (2.5.7)?

Visual
- [ ] Design tokens used, no literal colors/spacing; consistent with the design system and `ui-taste` guidance?
- [ ] Works at ~375 px, ~768 px, desktop; long and unicode content does not break layout?

## 9. AI features

Reference: `building-ai-features`.

- [ ] Prompts versioned in code, not built ad hoc from scattered strings; system/user content separated?
- [ ] Model output parsed with a schema (structured output / JSON schema) and validated; failure path handled?
- [ ] Untrusted content (user input, retrieved documents, tool results) cannot override instructions or trigger privileged tools (prompt injection)?
- [ ] Tool calls scoped to least privilege; destructive tools require confirmation?
- [ ] Timeouts, retries with backoff, and fallbacks on model/provider errors; token and cost limits per request/user?
- [ ] Eval set or golden tests cover the changed behavior; regression run attached?
- [ ] No PII or secrets sent to providers beyond what the PRD allows; logging redacts?
- [ ] Model IDs and parameters configured in one place?

## 10. Second-model pass (optional, high-risk)

Give an independent model the same inputs (WO, contract, diff range) with the instruction: "Think like an attacker and a chaos engineer. Find the input or sequence that breaks this change. Give file:line and the trigger." Treat its output as candidate findings: each must still pass the evidence gate. Disagreements between models go to the merge step, not straight into the verdict.

---

## Merging multi-lens results

1. Collect all findings; group by root cause (same line or same missing guard = one finding with secondary locations).
2. Keep the highest severity among duplicates only if its evidence passes the gate; otherwise downgrade.
3. Drop findings outside the diff unless they are named risks the diff makes reachable.
4. Combine ASK items into one question list with a recommendation per item.
5. Verdict: APPROVED only with spec PASS and no Critical/Important.

Adapted from garrytan/gstack review (MIT) and obra/superpowers requesting-code-review (MIT).
