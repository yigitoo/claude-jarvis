# OWASP ASVS 5.0 - Chapter Map

ASVS 5.0.0 was released in May 2025 with 17 chapters. Use it as the **requirement source**; the Top 10 is only awareness. Requirement IDs in 5.0 follow `v5.0.0-<chapter>.<section>.<requirement>`; always copy IDs from the official document (github.com/OWASP/ASVS), never from memory.

## Choosing a level

| Level | For | Typical products |
|---|---|---|
| L1 | Baseline every app should meet; mostly testable from outside | Marketing sites with accounts, internal tools with low-sensitivity data, MVPs without PII beyond email |
| L2 | Apps handling sensitive data or business-critical functions - the recommended default for most | B2B SaaS, anything with personal data, payments via a processor, admin consoles |
| L3 | High assurance: compromise causes serious harm | Finance, health records, critical infrastructure, identity providers |

Record the level in an ADR and in each work order ("ASVS L2: V6, V7, V8 apply").

## Chapter map - when it applies and what to check first

| Ch | Name | Applies when the work touches | Check first (paraphrased, read the chapter for exact requirements) | Skill / reference |
|---|---|---|---|---|
| V1 | Encoding and Sanitization | Rendering, templating, building queries/commands, parsing | Context-aware output encoding; parameterized queries; no unsafe deserialization; safe handling of SVG/Markdown | `owasp-2025-checklist.md` A05 |
| V2 | Validation and Business Logic | Any input; business flows | Schema validation server-side; business limits and anti-automation; sequential flow enforcement | A05, A06 |
| V3 | Web Frontend Security | Browser apps | CSP, cookie attributes, `nosniff`, framing protection, CORS, CSRF, SRI for third-party scripts | A02; `frontend-architecture` |
| V4 | API and Web Service | REST/GraphQL/WebSocket APIs | Content types, HTTP method handling, GraphQL depth/cost limits, WebSocket auth | `api-design` |
| V5 | File Handling | Uploads, downloads, file processing | Size/type limits, content checks, storage outside web root, safe serving, archive limits | SKILL.md "Input, Files" |
| V6 | Authentication | Login, signup, MFA, recovery | Password rules (aligned with NIST 800-63B), breached-password checks, MFA, recovery flows, anti-enumeration | `authn-authz.md` |
| V7 | Session Management | Sessions, cookies, logout | Session token entropy, rotation, timeouts, termination, re-auth for sensitive actions | `authn-authz.md` |
| V8 | Authorization | Any protected resource | Documented authz rules, function and object level checks, tenant isolation, field-level access | `authn-authz.md`, A01 |
| V9 | Self-contained Tokens | JWT, PASETO, signed cookies | Signature validation with allowed algorithms, claims (`exp`, `nbf`, `aud`, `iss`), key management | `authn-authz.md` |
| V10 | OAuth and OIDC | Acting as client, resource server or authorization server | Code + PKCE, redirect URI exact match, token audience, scopes, ID token validation | `authn-authz.md` |
| V11 | Cryptography | Encryption, hashing, randomness, keys | Approved algorithms, CSPRNG, key lifecycle, crypto inventory | A04 |
| V12 | Secure Communication | Any network traffic | TLS versions/ciphers, HSTS, certificate validation for outbound and service-to-service | A04 |
| V13 | Configuration | Deployment, environments, dependencies | Secrets management, least privilege, no debug in prod, dependency hygiene, unintended exposure | A02, A03, `secrets-and-supply-chain.md` |
| V14 | Data Protection | Sensitive data at rest/in transit/in caches | Data classification, minimization, client-side storage, caching headers for sensitive responses, retention | `data-modeling` |
| V15 | Secure Coding and Architecture | Design and code structure | Documented architecture/threat model, dependency isolation, safe concurrency, defensive coding | `threat-modeling`, A06, A10 |
| V16 | Security Logging and Error Handling | Logging, monitoring, errors | Security event logging, log protection, generic errors, fail-secure handling | A09, A10 |
| V17 | WebRTC | Real-time audio/video/data channels | TURN/STUN server security, media encryption, signaling security | Only if WebRTC is used |

## Work-order usage

In the work order (`../superskill/templates/work-order.md`) add:

```
Security: ASVS 5.0 L2 - V4 (API), V8 (Authorization), V16 (Logging)
Acceptance:
- [ ] Authz matrix tests for every operation (V8)
- [ ] Problem-details errors with no internal detail (V16)
- [ ] Request size and content-type enforced (V4)
```

In the review/report, list each applicable chapter with: requirements checked, evidence, gaps. Gaps become findings with the triage rules in SKILL.md.

## Mapping Top 10:2025 to ASVS chapters (approximate)

| Top 10 | Main ASVS chapters |
|---|---|
| A01 Broken Access Control | V8, V4, V3 (CORS), V2 |
| A02 Security Misconfiguration | V13, V3, V12 |
| A03 Software Supply Chain Failures | V13, V15 |
| A04 Cryptographic Failures | V11, V12, V14 |
| A05 Injection | V1, V2 |
| A06 Insecure Design | V2, V15 |
| A07 Authentication Failures | V6, V7, V9, V10 |
| A08 Software or Data Integrity Failures | V15, V13, V1 (deserialization) |
| A09 Security Logging and Alerting Failures | V16 |
| A10 Mishandling of Exceptional Conditions | V16, V15, V2 |

This mapping is a working aid, not an official OWASP cross-reference; confirm against the chapter text when it matters for compliance.

## Verification tips

- L1 requirements are largely black-box testable: DAST + manual checks cover much of them.
- L2/L3 need source review and design evidence: link threat models, ADRs and tests.
- Automate what you can: header tests, authz matrix tests, cookie attribute tests, dependency scans - and keep a short manual checklist for the rest per release.

## Review questions per chapter (fast pass before reading the chapter)

| Ch | Ask |
|---|---|
| V1 | Where does untrusted data meet a parser, interpreter or renderer? Is each sink encoded/parameterized? |
| V2 | Which business rules could be abused by repetition, ordering, negative values or concurrency? |
| V3 | Is CSP set without `unsafe-inline` scripts? Are cookies `__Host-`/`HttpOnly`/`Secure`/`SameSite`? |
| V4 | Are content types, methods and request sizes enforced? GraphQL depth/cost limited? |
| V5 | Can an upload be executable, oversized, an archive bomb, or served inline from our origin? |
| V6 | Can an attacker enumerate accounts, stuff credentials or bypass MFA through recovery? |
| V7 | Is the session rotated on login and privilege change, and killed server-side on logout? |
| V8 | Is every object load scoped, and is there a test for the cross-tenant case? |
| V9 | Are token algorithms pinned and `aud`/`iss`/`exp` checked? |
| V10 | Is PKCE used, redirect URI exact, ID token fully validated? |
| V11 | Is any crypto hand-rolled? Are keys in a KMS with rotation? |
| V12 | Is TLS enforced for every inbound and outbound connection, with certificate validation? |
| V13 | Could a secret reach the repo, image, logs or client bundle? Is debug off? |
| V14 | Is sensitive data minimized, cached safely (`Cache-Control: no-store`) and deleted on schedule? |
| V15 | Is there a current threat model and are dangerous functions wrapped in safe helpers? |
| V16 | Do security events reach a human, and do errors reveal nothing internal? |
| V17 | (WebRTC only) Are TURN credentials short-lived and media encrypted? |
