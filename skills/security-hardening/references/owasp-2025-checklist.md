# OWASP Top 10:2025 - Checks, Fixes, Tests

Source: top10.owasp.org/2025 (final list, verified Dec 2026). OWASP itself warns the Top 10 is an awareness document, not a complete standard - use ASVS 5.0 (`asvs-5-map.md`) for full requirements. For each category: what to check, the fix (TS/Node unless noted), and the test that proves it.

---

## A01 Broken Access Control (includes SSRF, BOLA/IDOR, BFLA)

**Checks**
- [ ] Every route has an explicit auth decision; public routes are opt-in
- [ ] Every object load is scoped by tenant/ownership; invisible objects return 404
- [ ] Function-level checks: admin/manager operations check the action, not just "logged in"
- [ ] List, search, export, download, bulk and background-job paths apply the same rules
- [ ] No mass assignment (`role`, `tenantId`, `ownerId`, `isAdmin` not writable from input)
- [ ] CORS: explicit origin allowlist; never reflect `Origin` with credentials
- [ ] Signed URLs short-lived and scoped to one object
- [ ] Outbound requests to user-supplied URLs pass the SSRF guard

**Fix: deny-by-default route registration**

```ts
type RouteAuth = { public: true } | { action: string };
function route(method: string, path: string, authSpec: RouteAuth, handler: Handler) {
  if (!authSpec) throw new Error(`route ${method} ${path} has no auth decision`); // fails at boot
  app.route({ method, url: path, preHandler: "public" in authSpec ? [] : [requireActor, requireAction(authSpec.action)], handler });
}
```

**Fix: no mass assignment**

```ts
const UpdateMember = z.object({ displayName: z.string().max(80).optional() }).strict(); // role not accepted
const input = UpdateMember.parse(req.body);
await members.update(actor, memberId, { displayName: input.displayName });
```

**Fix: SSRF guard (resolve, check every address, pin the IP)**

```ts
import { lookup } from "node:dns/promises";
import ipaddr from "ipaddr.js";
import { Agent, fetch } from "undici";

export async function safeFetch(raw: string, allowHosts?: Set<string>) {
  const url = new URL(raw);
  if (url.protocol !== "https:") throw new Error("only https");
  if (allowHosts && !allowHosts.has(url.hostname)) throw new Error("host not allowed");
  const addrs = await lookup(url.hostname, { all: true, verbatim: true });
  for (const { address } of addrs) {
    const ip = ipaddr.process(address);                 // unwraps IPv4-mapped IPv6
    if (ip.range() !== "unicast") throw new Error(`blocked address ${address}`); // allow only public unicast
  }
  const pinned = addrs[0].address;
  const dispatcher = new Agent({ connect: { lookup: (_h, _o, cb) => cb(null, [{ address: pinned, family: addrs[0].family }]) } });
  return fetch(url, { dispatcher, redirect: "manual", signal: AbortSignal.timeout(5000) }); // re-check any redirect target
}
```

Pinning the resolved IP defeats DNS rebinding (resolve-check-then-resolve-again). Where possible, also block egress to metadata endpoints at the network layer and use IMDSv2 on AWS.

**Tests**
- Cross-tenant: user in tenant 1 GETs/PATCHes/DELETEs tenant 2's object -> 404, no change in DB
- Role: member calls an admin-only operation -> 403
- Mass assignment: PATCH with `{"role":"owner"}` -> role unchanged (422 if `.strict()`)
- SSRF: `http://169.254.169.254/`, `http://[::ffff:127.0.0.1]/`, a hostname resolving to `10.0.0.5`, a redirect to `http://localhost` -> all rejected

---

## A02 Security Misconfiguration

**Checks**
- [ ] Debug mode, verbose errors, directory listings, admin consoles off in production
- [ ] Security headers on every response (below); `Server`/`X-Powered-By` version banners removed
- [ ] Default accounts/credentials removed; sample apps not deployed
- [ ] Object storage buckets private; public access blocked at account level
- [ ] Cloud IAM least privilege per service; no wildcard `*:*` policies
- [ ] Per-environment config reviewed; production secrets differ from staging
- [ ] Unused HTTP methods, ports and features disabled; preview deployments protected

**Fix: headers (Fastify + @fastify/helmet, adapt for your framework)**

```ts
await app.register(helmet, {
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"], scriptSrc: ["'self'"], objectSrc: ["'none'"],
      baseUri: ["'none'"], frameAncestors: ["'none'"], upgradeInsecureRequests: [],
    },
  },
  strictTransportSecurity: { maxAge: 63072000, includeSubDomains: true, preload: true },
  referrerPolicy: { policy: "strict-origin-when-cross-origin" },
});
app.addHook("onSend", async (_req, reply) => { reply.removeHeader("x-powered-by"); });
```

Prefer nonce- or hash-based CSP for inline scripts; never `'unsafe-inline'` for scripts in new code.

**Tests**: DAST baseline (ZAP) against staging; an integration test asserting headers on a sample route; request an unknown route in production mode -> generic 404 body without stack.

---

## A03 Software Supply Chain Failures

**Checks**
- [ ] Lockfile committed; CI installs with the frozen lockfile (`npm ci`, `pnpm install --frozen-lockfile`, `uv sync --locked`)
- [ ] SCA on every PR + daily; high/critical fail the build
- [ ] Automated update PRs (Dependabot/Renovate) with CI; merged on a schedule
- [ ] SBOM per release (CycloneDX/SPDX) stored with the artifact
- [ ] Third-party CI actions pinned by commit SHA; `permissions:` minimal; no secrets on fork PRs
- [ ] Install scripts reviewed/disabled where possible; new dependencies justified in the PR
- [ ] Build provenance/signing (Sigstore, SLSA) where the platform supports it
- [ ] Base images minimal and pinned by digest; rebuilt for patches

Details: `secrets-and-supply-chain.md`.

**Tests**: CI job fails on a seeded known-vulnerable package version in a scratch branch (prove the gate works once).

---

## A04 Cryptographic Failures

**Checks**
- [ ] TLS 1.2+ everywhere (1.3 preferred), HSTS; internal service traffic encrypted too where it crosses hosts
- [ ] Passwords: Argon2id (or scrypt/bcrypt for legacy); never fast hashes (SHA-*, MD5) for passwords
- [ ] Keys and secrets in a KMS/secret manager; rotation documented
- [ ] Random values from a CSPRNG (`crypto.randomBytes`, `crypto.randomUUID`, `secrets` in Python)
- [ ] Authenticated encryption only (AES-GCM, ChaCha20-Poly1305) via a vetted library (libsodium, Tink, platform KMS)
- [ ] High-risk fields encrypted at the application level or tokenized; card data never stored (use a processor)
- [ ] No sensitive data in URLs (logged by proxies) or in JWT payloads

**Fix: password hashing (argon2 npm package)**

```ts
import argon2 from "argon2";
// OWASP Password Storage Cheat Sheet minimum: m=19 MiB, t=2, p=1 - raise memory if latency allows
const hash = await argon2.hash(password, { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 });
const ok = await argon2.verify(hash, candidate);
if (ok && argon2.needsRehash(hash, { memoryCost: 19456, timeCost: 2 })) await rehashAndStore(candidate);
```

bcrypt truncates input at 72 bytes; if you must use it, enforce that or pre-hash carefully per library guidance.

**Fix: tokens for links (store only a hash)**

```ts
const token = randomBytes(32).toString("base64url");              // to the user
const tokenHash = createHash("sha256").update(token).digest("hex"); // to the DB, with expiry + used_at
```

---

## A05 Injection

**Checks**
- [ ] SQL only through parameter binding / query builder; dynamic identifiers (sort columns) from an allowlist
- [ ] No shell invocation with user input; if unavoidable, `execFile` with an argument array, never a shell string
- [ ] Templates auto-escape; no `dangerouslySetInnerHTML`/`v-html`/`|safe` with untrusted data; sanitize rich text with DOMPurify server- or client-side
- [ ] No `eval`, `new Function`, unsafe YAML/pickle/Java deserialization of untrusted input
- [ ] NoSQL operators stripped (`$where`, `$ne` in Mongo queries from JSON bodies) via strict schemas
- [ ] LDAP/XPath/header (CRLF) injection prevented by encoding/validation
- [ ] LLM output treated as untrusted input to all of the above

**Fix: dynamic sort without injection**

```ts
const SORTS = { createdAt: sql`created_at`, dueDate: sql`due_date` } as const;
const [dir, key] = q.sort.startsWith("-") ? [sql`DESC`, q.sort.slice(1)] : [sql`ASC`, q.sort];
const col = SORTS[key as keyof typeof SORTS];
if (!col) throw problemError(422, "invalid-sort", "Unsupported sort field.");
await db.execute(sql`SELECT ... WHERE tenant_id = ${t} ORDER BY ${col} ${dir}, id ${dir} LIMIT ${limit}`);
```

**Fix: shell**

```ts
import { execFile } from "node:child_process";
execFile("convert", [inputPath, "-resize", "800x800", outputPath], { timeout: 10000 }); // no shell, fixed binary
```

**Tests**: SAST (Semgrep/CodeQL) in CI; Schemathesis fuzzing shows no 5xx; unit tests with payloads (`' OR 1=1 --`, `$(id)`, `<script>`, `{"$ne": null}`) asserting 422 or literal handling.

---

## A06 Insecure Design

**Checks**
- [ ] Threat model exists and is current (`threat-modeling`)
- [ ] Abuse cases are acceptance criteria with tests (enumeration, replay, negative amounts, race on balance, refund limits)
- [ ] Business limits designed: max per day, max amount, velocity checks, cooling-off periods for sensitive changes
- [ ] Sensitive operations require re-authentication or step-up (change email/password, add payout account, export all data)
- [ ] Rate limits and quotas designed per operation class

**Fix: race-safe balance debit**

```sql
UPDATE wallets SET balance_minor = balance_minor - $1
WHERE id = $2 AND tenant_id = $3 AND balance_minor >= $1
RETURNING balance_minor;   -- 0 rows -> insufficient funds; no negative balance under concurrency
```

**Tests**: concurrent test firing 20 parallel debits that together exceed the balance -> sum of successes <= balance.

---

## A07 Authentication Failures

**Checks**
- [ ] Proven library / IdP; no custom crypto or token formats
- [ ] Password policy per NIST SP 800-63B-4 (length-based, breached-list check, no composition/rotation rules)
- [ ] MFA available, required for admins; passkeys offered
- [ ] Rate limits + progressive delays per account and per IP on login, MFA, reset, signup
- [ ] Uniform responses and timing for unknown vs known accounts
- [ ] Session ID rotated on login and privilege change; idle and absolute timeouts; logout invalidates server-side
- [ ] Reset tokens single-use, short-lived, hashed; all sessions revoked on password change
- [ ] Default/test accounts absent in production

Code: `authn-authz.md`.

**Tests**: 20 failed logins in a minute -> 429 with `Retry-After`; login response body/status identical for unknown email vs wrong password; session cookie value changes after login; reset token reuse -> rejected.

---

## A08 Software or Data Integrity Failures

**Checks**
- [ ] Webhook signatures verified on the raw body with constant-time compare + timestamp window + dedupe on ID
- [ ] Auto-update/plugin mechanisms verify signatures
- [ ] Artifacts built only by CI from protected branches; deploys reference immutable digests
- [ ] No deserialization of untrusted data into objects with behavior (Java/PHP/Python pickle, YAML `load`)
- [ ] CDN-loaded scripts use Subresource Integrity or are self-hosted
- [ ] Data integrity for critical records: DB constraints; audit log append-only

Webhook verification code: `api-design` `references/openapi-cookbook.md` section 7.

**Tests**: webhook with a bad signature -> 401; valid signature but timestamp 10 minutes old -> 401; same `webhook-id` twice -> processed once.

---

## A09 Security Logging and Alerting Failures

**Checks**
- [ ] Logged with actor, tenant, request/trace ID, outcome: login success/failure, MFA events, password/email changes, authz denials, admin actions, permission changes, input-validation failures at abnormal rates, rate-limit hits
- [ ] Never logged: passwords, tokens, session IDs, API keys, full card numbers, secrets, unnecessary PII
- [ ] Logs centralized, tamper-resistant (append-only or write-once storage for audit), retained per policy
- [ ] Alerts route to a human: spikes in auth failures, authz denials, 5xx on auth endpoints, admin actions out of hours, new admin created
- [ ] Clock sync (UTC) across services

**Fix: redaction at the logger**

```ts
import pino from "pino";
export const log = pino({
  redact: { paths: ["req.headers.authorization", "req.headers.cookie", "*.password", "*.token", "*.secret", "*.apiKey"], censor: "[REDACTED]" },
});
log.warn({ event: "authz.denied", actorId, tenantId, action, resourceType, resourceId, traceId }, "authorization denied");
```

**Tests**: unit test that serializing a request with `Authorization` produces `[REDACTED]`; staging drill: generate 50 failed logins, confirm the alert reaches the on-call channel.

---

## A10 Mishandling of Exceptional Conditions

**Checks**
- [ ] Authorization and validation failures deny (fail closed); errors inside policy checks deny
- [ ] One global error handler: generic RFC 9457 body, details only in logs with the trace ID
- [ ] Timeouts on every outbound call and DB statement; request body/size/time limits
- [ ] Multi-step writes transactional; no partial state on failure; compensations for cross-system steps
- [ ] Resource exhaustion handled: memory caps on uploads, pagination limits, regex without catastrophic backtracking (or RE2)
- [ ] Unhandled promise rejections/exceptions crash and restart cleanly rather than continuing in a bad state

**Fix: fail closed**

```ts
export function authorize(actor: Actor, action: Action, resource: Resource): void {
  let allowed = false;
  try { allowed = policy.evaluate(actor, action, resource) === true; }   // anything but true -> deny
  catch (err) { log.error({ err, action }, "policy evaluation failed"); }
  if (!allowed) { audit("authz.denied", actor, action, resource); throw new ForbiddenError(); }
}
```

**Fix: global handler**

```ts
app.setErrorHandler((err, req, reply) => {
  const known = err instanceof ProblemError;
  if (!known) req.log.error({ err }, "unhandled error");
  const status = known ? err.status : 500;
  reply.code(status).type("application/problem+json").send({
    type: known ? err.type : "about:blank",
    title: known ? err.title : "Internal Server Error",
    status, traceId: currentTraceId(),
  });
});
```

**Tests**: force the policy engine to throw -> request denied; force a DB timeout mid-operation -> no partial rows; send a 50 MB body -> 413 quickly.

---

## Release evidence table

Copy into the release report; every row needs evidence (test name, scan link, screenshot).

| Cat | Evidence | Status |
|---|---|---|
| A01 | authz matrix + cross-tenant + SSRF tests | |
| A02 | ZAP baseline triaged; header test | |
| A03 | SCA clean or accepted; SBOM attached; actions pinned | |
| A04 | Argon2id params; TLS config; secret scan full history | |
| A05 | SAST clean; fuzz no 5xx | |
| A06 | Threat model date; abuse-case tests | |
| A07 | Rate-limit, enumeration, session-rotation tests | |
| A08 | Webhook signature/replay tests; CI-only artifacts | |
| A09 | Redaction test; alert drill | |
| A10 | Fail-closed and limit tests | |
