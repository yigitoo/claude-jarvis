# Authentication and Authorization - Patterns with Code

Default rule: use a proven library or a managed identity provider. The code below shows the shape and the checks to demand from whatever you use - not an invitation to hand-roll an auth system.

## 1. Sessions vs JWT

| | Server-side session (opaque ID in cookie) | Self-contained token (JWT) |
|---|---|---|
| Revocation | Instant (delete the row/key) | Hard: wait for expiry, or keep a denylist (which is a session store again) |
| Size | Small cookie | Larger; grows with claims |
| Scaling | Shared store (Postgres/Redis) | Stateless verification |
| Data exposure | Nothing readable client-side | Payload is base64, readable by anyone |
| Best for | Browser apps (first-party) | Service-to-service, APIs for third parties, short-lived access tokens from an IdP |

**Default for a browser app talking to its own backend: server-side sessions in a cookie.** Use JWT access tokens when an IdP issues them or for machine clients - keep them short-lived (minutes).

## 2. Session cookies

```ts
// login succeeded
await sessions.revoke(req.cookies["__Host-session"]);           // rotate: never reuse a pre-login ID
const sid = randomBytes(32).toString("base64url");
await sessions.create({ idHash: sha256(sid), userId, tenantId, createdAt: now, lastSeenAt: now, mfa: true });
reply.setCookie("__Host-session", sid, {
  httpOnly: true, secure: true, sameSite: "lax", path: "/",     // __Host- requires Secure, Path=/, no Domain
  maxAge: 60 * 60 * 12,                                          // absolute lifetime cap
});
```

Rules:
- Store only a hash of the session ID server-side.
- Idle timeout (e.g. 30 min for sensitive apps) and absolute timeout (e.g. 12 h); enforce server-side on each request.
- Rotate on login, logout, MFA completion and privilege change.
- Logout deletes the server-side session; "log out everywhere" deletes all of the user's sessions.
- Revoke all sessions on password change, MFA reset and account recovery.

**CSRF** for cookie-authenticated mutations: `SameSite=Lax` blocks most cross-site POSTs; add defense in depth with an Origin/`Sec-Fetch-Site` check or a synchronizer/double-submit token:

```ts
app.addHook("preHandler", async (req) => {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return;
  const site = req.headers["sec-fetch-site"];
  const origin = req.headers.origin;
  if (site && site !== "same-origin" && site !== "none") throw new ForbiddenError("cross-site request");
  if (!site && origin && !ALLOWED_ORIGINS.has(origin)) throw new ForbiddenError("bad origin");
});
```

## 3. JWT verification

```ts
import { createRemoteJWKSet, jwtVerify } from "jose";
const JWKS = createRemoteJWKSet(new URL("https://idp.example.com/.well-known/jwks.json"));

export async function verifyAccessToken(token: string) {
  const { payload } = await jwtVerify(token, JWKS, {
    issuer: "https://idp.example.com/",
    audience: "https://api.example.com",
    algorithms: ["RS256"],               // pinned: rejects "none" and HS/RS confusion
    clockTolerance: 30,
  });
  return payload;                        // exp/nbf checked by jwtVerify
}
```

Rules: short `exp` (5-15 min); refresh tokens opaque, stored hashed, **rotated on every use with reuse detection** (reuse of an old refresh token revokes the whole family); no PII or secrets in claims; keys rotated via JWKS `kid`.

## 4. Passwords (NIST SP 800-63B-4)

- Minimum 15 characters when the password is the only factor; minimum 8 when used only as part of MFA; accept at least 64.
- No composition rules (no "one digit, one symbol"); no forced periodic changes - only on evidence of compromise.
- Check new passwords against breached and common-password lists (e.g. Have I Been Pwned range API with k-anonymity, or an offline list).
- Allow paste and password managers; show-password toggle.
- Hash with Argon2id (parameters in `owasp-2025-checklist.md` A04).

```ts
async function isBreached(password: string): Promise<boolean> {
  const sha1 = createHash("sha1").update(password).digest("hex").toUpperCase();
  const res = await fetch(`https://api.pwnedpasswords.com/range/${sha1.slice(0, 5)}`, { signal: AbortSignal.timeout(2000) });
  if (!res.ok) return false;                                  // policy decision: fail open here only with an offline fallback
  return (await res.text()).split("\n").some((l) => l.startsWith(sha1.slice(5)));
}
```

(SHA-1 here is only the k-anonymity lookup protocol, not password storage.)

## 5. Login, rate limiting, enumeration

```ts
app.post("/auth/login", { config: { rateLimit: { max: 10, timeWindow: "1 minute", keyGenerator: (r) => r.ip } } }, async (req, reply) => {
  const { email, password } = LoginInput.parse(req.body);
  await accountThrottle.check(email);                         // per-account progressive delay/lockout
  const user = await users.findByEmail(email);
  const ok = user ? await argon2.verify(user.passwordHash, password) : await argon2.verify(DUMMY_HASH, password); // equalize timing
  if (!user || !ok) {
    audit("auth.login_failed", { email: hashForLog(email), ip: req.ip });
    return problem(reply, 401, "invalid-credentials", "Email or password is incorrect.");  // same message always
  }
  // ...MFA step, then session rotation (section 2)
});
```

Same treatment for signup ("check your email" regardless of existence) and password reset.

## 6. Password reset and magic links

- Token: 32 random bytes, base64url; store SHA-256 hash, `expires_at` (15-60 min), `used_at`.
- Single use: `UPDATE ... SET used_at = now() WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now() RETURNING user_id`.
- On success: set new password, revoke all sessions and refresh tokens, notify the user by email.
- Links go only to the verified email; never include the token in logs or analytics (strip query strings in logging).

## 7. MFA and passkeys (WebAuthn)

WebAuthn Level 3 became a W3C Recommendation in 2026. Use a maintained server library (e.g. SimpleWebAuthn for Node, py_webauthn, webauthn4j, go-webauthn); do not parse attestation yourself.

Registration (shape with SimpleWebAuthn; check the current API of your version):

```ts
const options = await generateRegistrationOptions({
  rpName: "Example", rpID: "example.com", userName: user.email,
  userID: new TextEncoder().encode(user.id),
  attestationType: "none",
  authenticatorSelection: { residentKey: "preferred", userVerification: "preferred" },
  excludeCredentials: user.passkeys.map((p) => ({ id: p.credentialId })),
});
await challenges.save(user.id, options.challenge);           // single use, short TTL
// ...client calls navigator.credentials.create(), posts the response
const v = await verifyRegistrationResponse({ response: body, expectedChallenge, expectedOrigin: "https://example.com", expectedRPID: "example.com" });
if (v.verified) await passkeys.save(user.id, v.registrationInfo);  // store public key, counter, transports
```

Rules: challenge server-generated, single use; verify origin and RP ID; store credential public key and sign counter; allow multiple passkeys per account; keep a recovery path that is not weaker than the passkey (e.g. recovery codes stored hashed, or IdP-backed recovery). TOTP (RFC 6238) is an acceptable second factor; SMS is the weakest - avoid for high-value accounts.

Step-up authentication (fresh MFA within N minutes) before: changing email/password/MFA, adding payout details, exporting all data, deleting the account, admin actions.

## 8. OAuth 2.0 / OIDC as a client (RFC 9700)

- Authorization code flow **with PKCE (S256)** for every client type; never the implicit grant or resource-owner password grant.
- `state` (CSRF) and OIDC `nonce` generated per request, stored server-side or in a signed cookie, verified on callback.
- Redirect URIs registered and matched **exactly**.
- Validate the ID token: signature, `iss`, `aud` = your client ID, `exp`, `nonce`.
- Store tokens server-side (BFF pattern for SPAs) rather than in the browser.
- Request minimal scopes; treat refresh tokens as secrets.

Use a certified library (openid-client for Node, Authlib for Python, etc.).

## 9. Authorization models

| Model | Rule shape | Use when |
|---|---|---|
| RBAC | Role -> permissions (`member` can `invoice:read`) | Most B2B apps; start here |
| ABAC | Attributes of actor, resource, context (`resource.ownerId == actor.id`, `amount < 10000`, business hours) | Ownership, limits, context rules on top of roles |
| ReBAC | Relationships graph (user -> member of -> team -> owns -> doc) | Sharing, nested folders, Google-Docs-style permissions (Zanzibar-style engines: OpenFGA, SpiceDB) |

Central policy function (RBAC + ABAC):

```ts
type Actor = { id: string; tenantId: string; roles: Role[]; mfaAt?: Date };
const ROLE_PERMS: Record<Role, Set<Action>> = {
  owner:  new Set(["invoice:read", "invoice:write", "invoice:refund", "member:manage"]),
  admin:  new Set(["invoice:read", "invoice:write", "invoice:refund"]),
  member: new Set(["invoice:read"]),
};

export function can(actor: Actor, action: Action, res: { tenantId: string; ownerId?: string; amountMinor?: number }): boolean {
  if (res.tenantId !== actor.tenantId) return false;                         // tenant wall first
  if (!actor.roles.some((r) => ROLE_PERMS[r].has(action))) return false;     // RBAC
  if (action === "invoice:refund" && (res.amountMinor ?? 0) > 100_000 && !recentMfa(actor)) return false; // ABAC step-up
  return true;
}
```

Keep policies in one module with exhaustive tests; consider a policy engine (Cerbos, OPA, Oso, OpenFGA) when rules multiply or must be shared across services.

## 10. Tenant isolation

Layers (use at least the first two):

1. **Scoped repository**: every query function takes the actor/tenant; there is no unscoped `findById` exported.
2. **Postgres RLS** as defense in depth (`data-modeling` SKILL.md): `FORCE ROW LEVEL SECURITY`, `set_config('app.tenant_id', $1, true)` per transaction, app role without `BYPASSRLS`.
3. **Composite foreign keys** so a row cannot reference another tenant's row: `FOREIGN KEY (tenant_id, project_id) REFERENCES projects (tenant_id, id)`.
4. **Cache keys, search indexes, vector stores, object storage prefixes and queues** all carry the tenant.

```ts
export function invoiceRepo(tx: Tx, actor: Actor) {
  return {
    byId: (id: string) => tx.query.invoices.findFirst({ where: and(eq(invoices.id, id), eq(invoices.tenantId, actor.tenantId)) }),
    list: (q: ListQuery) => tx.select().from(invoices).where(eq(invoices.tenantId, actor.tenantId)) /* + filters */,
  };
}
```

## 11. Authorization test matrix

Generate from the contract; one row per operation:

```ts
const cases = [
  { op: "GET /invoices/:id",            owner: 200, admin: 200, member: 200, otherTenant: 404, anon: 401 },
  { op: "POST /invoices/:id/refunds",   owner: 201, admin: 201, member: 403, otherTenant: 404, anon: 401 },
  { op: "DELETE /members/:id",          owner: 204, admin: 403, member: 403, otherTenant: 404, anon: 401 },
];
for (const c of cases) for (const [who, expected] of Object.entries(c).filter(([k]) => k !== "op")) {
  it(`${c.op} as ${who} -> ${expected}`, async () => {
    const res = await callAs(who, c.op, fixtures);
    expect(res.status).toBe(expected);
    if (expected >= 400) await expectNoSideEffects();
  });
}
```

A missing row for an operation is a finding. Run it on every PR.

## 12. Service-to-service and machine auth

- Prefer workload identity (cloud IAM, SPIFFE/mTLS) over static API keys between services.
- API keys for customers: random 32+ bytes with a recognizable prefix (`sk_live_...`) for secret scanning, stored hashed, scoped (permissions, tenant), rotatable, with last-used tracking.
- Webhooks inbound: signature verification (`api-design` cookbook).
