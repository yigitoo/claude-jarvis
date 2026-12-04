---
name: security-hardening
description: Use when building or reviewing anything that touches authentication, sessions, tokens, permissions, tenants, user input, file uploads, outbound URLs, secrets, dependencies, CI pipelines, webhooks, admin features or LLM features, when a security scanner reports findings, before any release, or when the user asks for a secure, hardened or "no vulnerability left open" system - gives the OWASP Top 10:2025, ASVS 5.0 and OWASP LLM Top 10 2025 rulebook with concrete checks, code fixes and tests.
---

# Security Hardening

## Overview

Secure by default, verified by tests. Every request is authenticated, authorized for the specific object, and validated on the server; every known finding is fixed or carries a signed, expiring accepted risk.

**Core principle:** controls you did not test do not exist. "No vulnerability left open" means **none known and unaddressed** - so you must look (threat model, scans, abuse-case tests) and then close or explicitly accept every finding.

## When to Use

- Every work order touching auth, sessions, permissions, tenancy, input, files, outbound calls, secrets, dependencies, CI/CD, webhooks, admin, payments or LLM features
- Code review security lens (Gate C) - with `code-review`
- Scanner output (SAST, SCA, secret scan, DAST) needs triage
- Pre-release security gate (method in `threat-modeling`)
- The user asks "is this secure?" or demands zero open vulnerabilities

**When NOT to use alone:**
- Finding *what* can go wrong in a new design -> `threat-modeling` first (method), then this skill (rules)
- Incident response to an active breach -> `operations-sre` incident process, then this skill for the fix

Standards (verified Dec 2026): **OWASP Top 10:2025** (top10.owasp.org/2025), **OWASP ASVS 5.0.0** (May 2025, 17 chapters), **OWASP Top 10 for LLM Applications 2025** (genai.owasp.org), **NIST SP 800-63B-4** (passwords), **RFC 9700** (OAuth 2.0 Security BCP, Jan 2025), **WebAuthn Level 3** (W3C Recommendation, 2026).

## The Iron Law

```
DENY BY DEFAULT. EVERY REQUEST IS AUTHENTICATED, AUTHORIZED FOR THE SPECIFIC
OBJECT, AND VALIDATED - ON THE SERVER. CLIENT CHECKS ARE UX, NOT SECURITY.
EVERY FINDING IS FIXED WITH A REGRESSION TEST, OR ACCEPTED WITH OWNER + EXPIRY + SIGN-OFF.
```

Security-sensitive actions - rotating production secrets, changing auth providers, disabling protections, anything irreversible, legal notification duties - are a stop condition: ask the user.

## Process

Create a todo per step.

1. **Threat model** the change with `threat-modeling` (DFD, STRIDE, abuse cases). Output: threat list with IDs.
2. **Pick the ASVS level:** L1 for most products, L2 for sensitive or business-critical data (default for B2B SaaS, anything with PII or money), L3 for high assurance (finance, health, critical infrastructure). Map requirements with `references/asvs-5-map.md`.
3. **Build with the secure defaults** (below) and the category checks in `references/owasp-2025-checklist.md`.
4. **Write the security tests first** (`test-driven-development`): authz matrix (role x operation x own/other/cross-tenant), validation limits, abuse cases from step 1.
5. **Scan in CI:** secrets, SAST, SCA, container/IaC, plus DAST and API fuzzing against staging for public APIs (`references/secrets-and-supply-chain.md`, `threat-modeling` test plan).
6. **Triage every finding:** fix + regression test; or false positive with an inline reason; or accepted risk with owner, expiry and PM sign-off (user sign-off if high/critical). Nothing stays "open".
7. **Review** against the Top 10 table before Gate C; attach evidence (test output, scan reports) to the work-order report.

## OWASP Top 10:2025 - one-line checks

Full checks, code fixes and tests per category: `references/owasp-2025-checklist.md`.

| # | Category | Must be true |
|---|---|---|
| A01 | Broken Access Control (incl. SSRF) | Authz per operation and per object; deny by default; tenant scope central; 404 for invisible objects; CORS allowlist; outbound user URLs allowlisted with private/metadata IPs blocked |
| A02 | Security Misconfiguration | Hardened defaults; no debug/stack traces in prod; security headers; least-privilege IAM; no default creds; private buckets |
| A03 | Software Supply Chain Failures | Lockfiles; SCA + scheduled updates; SBOM per release; CI actions pinned by SHA; least-privilege CI tokens; provenance where possible |
| A04 | Cryptographic Failures | TLS everywhere; keys in a manager; Argon2id for passwords; vetted libraries only; sensitive fields encrypted/tokenized |
| A05 | Injection | Parameterized queries; no string-built SQL/shell/LDAP; schema validation; output encoding; safe deserialization; LLM output treated as input |
| A06 | Insecure Design | Threat model done; abuse cases in acceptance criteria; business limits designed in |
| A07 | Authentication Failures | Proven auth; MFA/passkeys; credential-stuffing protection; secure sessions; no user enumeration |
| A08 | Software or Data Integrity Failures | Signatures verified on webhooks, updates, artifacts; no untrusted deserialization; protected pipeline |
| A09 | Security Logging and Alerting Failures | Auth, authz-denied, admin and validation events logged with actor + request ID; no secrets/PII; alerts reach a human |
| A10 | Mishandling of Exceptional Conditions | Fail closed; generic problem-details errors; timeouts and resource limits; no partial state |

## ASVS 5.0 chapters

V1 Encoding and Sanitization - V2 Validation and Business Logic - V3 Web Frontend Security - V4 API and Web Service - V5 File Handling - V6 Authentication - V7 Session Management - V8 Authorization - V9 Self-contained Tokens - V10 OAuth and OIDC - V11 Cryptography - V12 Secure Communication - V13 Configuration - V14 Data Protection - V15 Secure Coding and Architecture - V16 Security Logging and Error Handling - V17 WebRTC.

Reference requirements by chapter in work orders ("meets ASVS V8 at L2"). Read the chapter for the area you build; never quote individual requirement numbers from memory.

## Secure Defaults (bake into the project template)

- Deny-by-default authz middleware; routes opt **in** to public access explicitly
- Schema validation on every body/query/header; unknown fields rejected; body size limit; JSON depth limit
- Parameterized queries only; raw-query helpers flagged by SAST
- Cookies `__Host-` prefix, `HttpOnly; Secure; SameSite=Lax`; CSRF protection on cookie-auth mutations
- Security headers globally: `Strict-Transport-Security`, `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `frame-ancestors` via CSP, `Referrer-Policy`
- RFC 9457 generic error bodies; no stack traces outside development
- Timeouts and size limits on every outbound call; outbound URL allowlist
- Secrets only from the secret manager/env; pre-commit + CI secret scanning
- Rate limits on auth, signup, reset, search, export and LLM endpoints
- Audit log for auth events, permission changes, admin actions
- App DB role least-privilege (no DDL, no `BYPASSRLS`); separate migration role
- Lockfiles committed; automated update PRs; CI actions pinned by SHA

## Authentication (summary)

- Proven library or managed identity provider (OIDC). Never invent password storage, token formats or reset flows.
- Passwords per NIST SP 800-63B-4: minimum 15 characters when the password is the only factor (8 when used only within MFA), allow at least 64, no composition rules, no forced periodic rotation, check against breached/common lists, allow paste and password managers. Hash with Argon2id.
- Offer passkeys (WebAuthn) and MFA; require MFA for admins.
- Reset and magic links: single use, short expiry, stored hashed, invalidate sessions on password change; identical responses whether or not the account exists.
- OAuth/OIDC per RFC 9700: authorization code flow with PKCE (S256); no implicit grant; validate `state`/`nonce`, issuer, audience; exact redirect URI matching.

Code, session vs JWT trade-offs, passkeys, RBAC/ABAC and tenant isolation: `references/authn-authz.md`.

## Sessions and Tokens (summary)

- Browser apps: server-side sessions (or short-lived tokens) in `HttpOnly; Secure; SameSite` cookies; rotate the session ID on login and privilege change; idle and absolute timeouts; server-side logout.
- JWTs: verify with a pinned algorithm and key set (reject `none` and algorithm switching), check `exp`, `iss`, `aud`; short TTL; refresh-token rotation with reuse detection; no secrets or PII in claims.
- Never store tokens in `localStorage` when an `HttpOnly` cookie works.

## Authorization (summary)

- One central policy function: `authorize(actor, action, resource)`. No scattered `if (user.role === "admin")`.
- Object-level checks on every read and write - including list filters, exports, file downloads, background jobs, webhooks and LLM tools.
- Load resources through a tenant-scoped repository; return 404 for invisible objects.
- Mass assignment: map request DTOs to explicit fields; never spread a request body into a model.
- Test matrix: each role x operation has an allowed and a denied case, plus a cross-tenant case.

<Bad>
```ts
app.get("/invoices/:id", auth, async (req) => db.invoice.findUnique({ where: { id: req.params.id } }));
```
Any authenticated user reads any tenant's invoice by ID (IDOR, A01).
</Bad>

<Good>
```ts
app.get("/invoices/:id", auth, async (req, reply) => {
  const invoice = await invoices.findForActor(req.actor, req.params.id);   // WHERE id = $1 AND tenant_id = $2
  if (!invoice) return problem(reply, 404, "not-found", "Resource not found.");
  authorize(req.actor, "invoice:read", invoice);                            // role/ownership policy
  return toInvoiceDto(invoice);                                             // explicit output fields
});
// test: it("returns 404 for another tenant's invoice", ...) and it("returns 403/404 for member without invoice:read", ...)
```
</Good>

## Input, Files, Outbound Calls (summary)

- Validate with schemas at the boundary (size, type, format, ranges); limit body size and JSON depth.
- Files: check type by magic bytes, cap size, store in object storage outside the web root, random keys, serve via short-lived signed URLs with `Content-Disposition: attachment` for untrusted types, scan shared files, never trust the filename; reject archives or limit decompressed size (zip bombs).
- SSRF: user-supplied URLs only through an allowlist; resolve DNS and block private, loopback, link-local (incl. `169.254.169.254`), CGNAT and IPv6 ULA ranges; connect to the vetted IP; no redirects to internal hosts. Code in `references/owasp-2025-checklist.md` (A01).

## Secrets and Supply Chain (summary)

- Secrets in a secret manager or the platform's encrypted env vars; never in the repo, images, logs, errors, client bundles or tickets. A leaked secret is **rotated now**, not just deleted from history.
- Pre-commit + CI secret scanning (gitleaks, TruffleHog, GitHub push protection).
- Short-lived credentials via OIDC workload identity for CI and cloud.
- Dependencies added deliberately (maintenance, popularity, license, transitive weight); lockfile diffs reviewed; automated update PRs; SCA (`npm audit`, `pip-audit`, `govulncheck`, `cargo audit`, OSV-Scanner).
- SBOM per release (CycloneDX or SPDX, e.g. Syft); CI actions pinned by SHA, minimal `permissions:`, no secrets to fork PRs.

Details and CI config: `references/secrets-and-supply-chain.md`.

## AI / LLM Features (summary)

Treat model input and output as untrusted. OWASP Top 10 for LLM Applications 2025: LLM01 Prompt Injection, LLM02 Sensitive Information Disclosure, LLM03 Supply Chain, LLM04 Data and Model Poisoning, LLM05 Improper Output Handling, LLM06 Excessive Agency, LLM07 System Prompt Leakage, LLM08 Vector and Embedding Weaknesses, LLM09 Misinformation, LLM10 Unbounded Consumption.

- No prompt fully prevents injection; limit what a successful injection can do (least agency, user's permissions, confirmation for side effects).
- Model output never reaches SQL, shell, `eval`, HTML or URLs without the same validation as user input.
- No secrets in system prompts; RAG filtered by the requester's tenant and permissions.
- Rate limits, token caps, loop caps, timeouts.

Per-item controls and tests: `references/llm-security.md`. Feature design: `building-ai-features`.

## Finding Triage

| Finding | Action |
|---|---|
| True positive | Fix + regression test reproducing it; link the test in the report |
| False positive | Inline suppression with a specific reason (`// nosemgrep: <rule> - value is a server constant`) |
| Cannot fix now | Accepted risk: description, severity, owner, expiry date, compensating control; PM signs; user signs if high/critical |
| Verified secret leak | Rotate immediately, then clean history; check logs for use |

Fail the build on new high/critical findings and any verified secret.

## Common Rationalizations

| Excuse | Reality |
|---|---|
| "The UI hides the button, so it's protected" | Anyone can call the API. Authorize on the server, per object. |
| "IDs are UUIDs, nobody can guess them" | IDs leak in URLs, logs, referrers and exports. Check ownership anyway. |
| "It's an internal admin endpoint" | Internal is one misconfiguration away from public. Auth + MFA + audit. |
| "I'll write a quick JWT/crypto helper" | Use a vetted library. Home-made crypto fails silently. |
| "We'll rotate the leaked key later" | It is already scraped. Rotate now. |
| "That package has lots of stars" | Typosquats and hijacked maintainers have stars too. Check, pin, scan. |
| "The system prompt tells the model to ignore injected instructions" | Prompts are not a security boundary. Limit tools, validate outputs. |
| "On error, just let the request through" | Fail closed (A10). |
| "Scanners are green, so we're secure" | Scanners miss authz and business logic. Abuse-case tests catch those. |
| "It's just a low, ignore it" | Close it or accept it with owner and expiry. Silent "ignore" is an open vulnerability. |

## Red Flags - STOP

- A route without an explicit auth decision
- A query by ID without a tenant/ownership condition
- `req.body` spread into a model or ORM `update`
- String-concatenated SQL, shell or HTML
- A fetch to a user-supplied URL without the SSRF guard
- A secret literal in code, config, test fixtures or a prompt
- `catch {}` around an authorization check
- A finding closed without a test, reason or signed acceptance

## Quick Reference

| Area | Default |
|---|---|
| Passwords | Argon2id; >= 15 chars single-factor; breached-list check; no rotation rules |
| MFA | Passkeys/WebAuthn or TOTP; required for admins |
| Browser session | Server-side session, `__Host-` cookie, `HttpOnly; Secure; SameSite=Lax` |
| OAuth | Code + PKCE S256; exact redirect URIs (RFC 9700) |
| Authz | Central `authorize(actor, action, resource)`; tenant-scoped loads; 404 |
| SQL | Parameterized only; RLS as defense in depth |
| Errors | RFC 9457 generic; details only in logs |
| Secrets | Manager + scanning; rotate on leak |
| Supply chain | Lockfile, SCA, SBOM, SHA-pinned actions |
| LLM | Least agency, output validation, tenant-filtered RAG, caps |

## Integration

- **Before:** `threat-modeling` (threats and abuse cases this skill mitigates), `api-design` (auth schemes, rate limits, webhook signatures)
- **During:** `test-driven-development` (security tests first), `data-modeling` (RLS, PII, encryption), `backend-architecture` (per-work-order checklist)
- **After:** `code-review` (security lens with `../superskill/prompts/reviewer.md`), `verification-before-completion` (paste scan and test output), `operations-sre` (security logging, alerting, incidents)
- **Related:** `building-ai-features` (LLM controls in practice), `frontend-architecture` (CSP, token handling, accessible authentication)
- **Shared assets:** `../superskill/templates/report.md` (findings and accepted risks), `../superskill/templates/rfc.md` (security section)
- **References:** `references/owasp-2025-checklist.md`, `references/asvs-5-map.md`, `references/authn-authz.md`, `references/secrets-and-supply-chain.md`, `references/llm-security.md`

Rationalization-table and red-flag format adapted from obra/superpowers test-driven-development (MIT).
