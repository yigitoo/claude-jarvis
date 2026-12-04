# Security

**Purpose:** make security a property of every work order, not a late audit. Map controls to the **OWASP Top 10:2025** (what goes wrong most) and verify them with **OWASP ASVS 5.0.0** (May 2025; 17 chapters; levels L1-L3).

**When to use:** every backend work order (run the checklist); design of auth, permissions, file uploads, payments, AI/LLM features; the security lens in [code-review.md](../engineering/code-review.md); release readiness at Gate C.

## The Iron Law

```
DENY BY DEFAULT. VALIDATE AT THE EDGE. AUTHORIZE EVERY OBJECT. NEVER HAND-ROLL CRYPTO OR AUTH.
```

## Pick an ASVS level

| Level | Use for |
|---|---|
| **L1** | Every app: the baseline; most items testable from outside |
| **L2** | Apps holding personal data, B2B SaaS, anything with payments or accounts (default for superskill projects) |
| **L3** | High-value targets: health, finance, critical infrastructure |

Record the level in the PRD's non-functional requirements and in an ADR.

## OWASP Top 10:2025 -> controls -> ASVS 5.0 chapters

| Risk | Concrete controls (checklist) | ASVS 5.0 chapters |
|---|---|---|
| **A01 Broken Access Control** (incl. SSRF) | Deny by default; authorization in the service layer for every operation; object-level checks (`WHERE id = $1 AND org_id = $ctx`); 404 for others' objects; no IDs trusted from the client for ownership; CORS allowlist; SSRF: allowlist outbound hosts, block private/link-local/metadata IPs, no raw URL fetch from user input | V8 Authorization, V4 API and Web Service, V3 Web Frontend Security |
| **A02 Security Misconfiguration** | Hardened defaults; debug off in prod; security headers (CSP, HSTS, `X-Content-Type-Options`, frame-ancestors); no default creds; least-privilege cloud IAM; config validated at boot | V13 Configuration, V3 Web Frontend Security |
| **A03 Software Supply Chain Failures** | Lockfiles committed; pinned CI actions (by SHA); dependency scanning (Dependabot/Renovate + `npm audit`/OSV-Scanner); SBOM (CycloneDX or SPDX) per release; review new deps (maintainers, downloads, install scripts); provenance/signing where available (SLSA, Sigstore) | V15 Secure Coding and Architecture, V13 Configuration |
| **A04 Cryptographic Failures** | TLS everywhere; HSTS; vetted libraries only; passwords hashed with Argon2id (or scrypt/bcrypt per OWASP Password Storage Cheat Sheet); secrets/keys in a KMS or secret manager; no secrets in URLs | V11 Cryptography, V12 Secure Communication, V14 Data Protection |
| **A05 Injection** | Parameterized queries/ORM only; schema validation of every input; output encoding by context; no shell with user input (use arg arrays); template auto-escaping on; XSS: framework escaping + CSP | V1 Encoding and Sanitization, V2 Validation and Business Logic |
| **A06 Insecure Design** | Threat model per M/L feature (below); abuse cases as acceptance criteria; rate limits on business actions (coupon redemption, invites); business-logic invariants tested | V2 Validation and Business Logic, V15 Secure Coding and Architecture |
| **A07 Authentication Failures** | Managed auth provider or framework-native auth; MFA available (passkeys/WebAuthn preferred); login/reset/OTP rate limited; generic error messages; breached-password check; session rotation on login; secure cookie flags (`HttpOnly`, `Secure`, `SameSite`) | V6 Authentication, V7 Session Management, V9 Self-contained Tokens, V10 OAuth and OIDC |
| **A08 Software or Data Integrity Failures** | Verify webhook signatures; signed artifacts; no unsafe deserialization of untrusted data; CI/CD protected (branch protection, required reviews, OIDC to cloud instead of long-lived keys) | V15 Secure Coding and Architecture, V4 API and Web Service |
| **A09 Security Logging & Alerting Failures** | Log authn events, authz denials, admin actions, high-value transactions with actor + request ID; no secrets/PII in logs; alerts on spikes (failed logins, 5xx, 403s); retention defined | V16 Security Logging and Error Handling |
| **A10 Mishandling of Exceptional Conditions** | Fail closed (errors deny, never allow); one global error handler returning RFC 9457 without stack traces; timeouts on all I/O; resource limits (body size, upload size, pagination caps, query timeouts); transactions roll back on error | V16 Security Logging and Error Handling, V2 Validation and Business Logic |

Also check where relevant: **V5 File Handling** (uploads: size/type limits, content sniffing, store outside web root or in object storage with signed URLs, malware scan for user-shared files) and **V17 WebRTC** (only if you use it).

## Authentication

- Prefer a managed identity provider or the framework's maintained auth library. Do not write password storage, session or token code from scratch.
- Browser apps: server-side sessions in `HttpOnly; Secure; SameSite=Lax` cookies are the simplest safe default. CSRF protection for cookie-authenticated state-changing requests (SameSite + CSRF token or Origin check).
- JWTs: short-lived access tokens, verify `alg` against an allowlist, `iss`, `aud`, `exp`; never accept `none`; revocation strategy for refresh tokens (rotation + reuse detection).
- SSO for B2B: OIDC (and SAML only if customers require it) via a provider.
- Account recovery is part of auth: tokens single-use, short-lived, hashed at rest.

## Authorization

- Model it explicitly: roles (RBAC) for simple products; relationships/attributes (ReBAC/ABAC) when sharing, teams and per-object permissions appear.
- One `can(actor, action, resource)` function per module, called in services - not scattered `if user.isAdmin`.
- Test matrix per endpoint: anonymous, wrong tenant, wrong role, owner, admin. The "wrong tenant" test is mandatory.

## Secrets

- Source: environment variables injected by the platform or a secret manager; validated at boot.
- `.env` files are git-ignored; commit `.env.example` with names only.
- Secret scanning in CI and pre-commit (e.g. gitleaks, GitHub secret scanning). A leaked secret is rotated, not just deleted from history.
- Separate secrets per environment; least privilege per service.

## Threat modeling (M/L features, 20 minutes)

For each new feature in the RFC, answer (STRIDE-lite):
1. What are we building? (data flow sketch with trust boundaries)
2. What can go wrong? Spoofing, Tampering, Repudiation, Information disclosure, Denial of service, Elevation of privilege.
3. What are we doing about it? (controls -> acceptance criteria / tests)
4. Did we do a good job? (reviewed at Gate B by the eng lens in [plan-review.md](../pm/plan-review.md))

## AI / LLM features

Follow the **OWASP Top 10 for LLM Applications 2025** (LLM01 Prompt Injection, LLM02 Sensitive Information Disclosure, LLM05 Improper Output Handling, LLM06 Excessive Agency, LLM07 System Prompt Leakage, LLM10 Unbounded Consumption, and the rest of the list).

- **Treat all model input as untrusted**, including retrieved documents, web pages, emails, tool results - indirect prompt injection lives there. Instructions inside data are data.
- **Least agency:** tools exposed to the model get the minimum scope; the model acts with the *end user's* permissions, never a service superuser. Authorization is checked in your code on every tool call, not by the prompt.
- **Human confirmation** for irreversible or external actions (sending email, payments, deleting, posting).
- **Treat model output as untrusted input:** validate structured output against a schema; encode before rendering (no raw HTML/markdown links to arbitrary URLs - exfiltration via image URLs is a known pattern); never pass output to `eval`, shell, SQL.
- **No secrets in system prompts**; assume the prompt will leak.
- **Isolate tenants** in retrieval: vector search filtered by tenant/permission before ranking.
- **Bound consumption:** per-user rate limits, max tokens, timeouts, cost alerts.
- **Log** prompts/outputs for abuse investigation with PII handling defined; evaluate with adversarial test cases (injection strings in documents) in CI.

## Process per work order

1. Identify assets and actors touched (data classes, roles).
2. Run the Top 10 table above for the change; tick only what applies; add missing controls as tests first ([tdd.md](../engineering/tdd.md)).
3. Run scanners available in the project (dependency audit, SAST such as Semgrep/CodeQL, secret scan) and paste results.
4. Note residual risks in the report as DONE_WITH_CONCERNS if anything is accepted rather than fixed.

## Release gate (Gate C)

- [ ] ASVS level chosen; relevant chapters reviewed for changed areas.
- [ ] Authorization tests (wrong tenant / wrong role) pass for every new endpoint.
- [ ] Dependency audit: no known critical/high vulns without an accepted, dated exception.
- [ ] Secrets scan clean; new secrets in the secret manager for every environment.
- [ ] Security headers verified on the deployed preview.
- [ ] Rate limits on auth and expensive endpoints.
- [ ] Logging of security events confirmed, without PII/secrets.
- [ ] SBOM generated for the release (L2+).

## Red flags

| Thought | Reality |
|---|---|
| "The frontend hides that button, so it's safe" | Attackers use curl. Authorize on the server. |
| "It's behind auth, so it's fine" | Authenticated users attack other tenants. Object-level checks. |
| "I'll write a quick JWT/hash helper" | Use a maintained library. Crypto bugs are silent. |
| "Just log the request body for debugging" | You just logged passwords and tokens. |
| "The prompt says the model must not do X" | Prompts are not access control. Enforce in code. |
| "That dependency has lots of stars" | Check maintainers, install scripts, and recent ownership changes. |
| "Errors can show details, it helps users" | Details help attackers. Problem Details with safe messages, trace ID for support. |

## Outputs

- Threat model section in the RFC; security acceptance criteria in work orders.
- Scanner output pasted in reports; SBOM attached to releases.
- ADRs for auth provider, ASVS level, and any accepted risk.

Related: [backend.md](backend.md), [api-design.md](api-design.md), [data.md](data.md), [operations.md](operations.md), [code-review.md](../engineering/code-review.md), [delivery.md](../pm/delivery.md)
