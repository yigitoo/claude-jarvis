# Security

## Purpose / When to use

Build and review backend features so they are secure by default. Use it on every work order that touches auth, permissions, user input, files, secrets, dependencies, external calls or AI/LLM features; in Design for threat modeling; and in Verify (Gate C) as the security lens of `playbooks/engineering/code-review.md`.

Standards used here (verified Dec 2026): **OWASP Top 10:2025** (top10.owasp.org/2025), **OWASP ASVS 5.0.0** (May 2025, 17 chapters), **OWASP Top 10 for LLM Applications 2025** (genai.owasp.org).

```
IRON LAW: DENY BY DEFAULT. EVERY REQUEST IS AUTHENTICATED, AUTHORIZED FOR THE SPECIFIC
OBJECT, AND VALIDATED - ON THE SERVER. CLIENT CHECKS ARE UX, NOT SECURITY.
```

Security-sensitive actions (rotating production secrets, changing auth providers, disabling protections, anything irreversible) are a stop condition: ask the user (SKILL.md rule 7).

## Process

1. **Threat model** (Design, 15 minutes for M, longer for L): data flow diagram with trust boundaries; for each boundary ask STRIDE-style questions (spoofing, tampering, repudiation, information disclosure, denial of service, elevation of privilege). Write the top risks and mitigations in the RFC.
2. **Pick the ASVS level**: L1 for most products, L2 for apps handling sensitive or business-critical data, L3 for high-assurance (finance, health, critical infra). Use the chapters below as the requirement source.
3. **Build with the checklist** below; write tests for authz rules (including "user A cannot read B's object").
4. **Scan in CI**: dependency/SCA scan, secret scan, SAST; DAST or API fuzzing against staging for public APIs.
5. **Review** with the Top 10 mapping before Gate C. Findings: fix, or log an explicit accepted risk with the PM.

## OWASP Top 10:2025 - mapped checklist

| # | Category | Check |
|---|---|---|
| A01 | Broken Access Control (incl. SSRF) | Authz per operation and per object (no IDOR); deny by default; tenant scoping central; 404 for objects the caller can't see; CORS allowlist; outbound requests to user-supplied URLs go through an allowlist and block internal/metadata addresses |
| A02 | Security Misconfiguration | Hardened defaults; no debug/stack traces in prod; security headers (HSTS, CSP, `X-Content-Type-Options`, frame-ancestors); least-privilege cloud IAM; no default credentials; config reviewed per environment |
| A03 | Software Supply Chain Failures | Lockfiles committed; dependencies scanned (SCA) and updated on a schedule (Dependabot/Renovate); SBOM generated (CycloneDX or SPDX); CI pinned actions by SHA, least-privilege tokens; signed/provenance builds where possible (Sigstore, SLSA) |
| A04 | Cryptographic Failures | TLS everywhere; secrets and keys in a manager; passwords with Argon2id (or scrypt/bcrypt); vetted libraries only, no home-made crypto; sensitive fields encrypted or tokenized |
| A05 | Injection | Parameterized queries/ORM bindings only; no string-built SQL, shell or LDAP; schema validation at the boundary; output encoding in templates; safe deserialization; prompt injection for LLM features (below) |
| A06 | Insecure Design | Threat model done; abuse cases in acceptance criteria (rate limits, enumeration, business-logic limits like "max refunds"); secure defaults designed in, not bolted on |
| A07 | Authentication Failures | Proven auth library/provider; MFA/passkeys available; credential-stuffing protection (rate limits, breached-password check); secure session handling; uniform login/reset responses (no user enumeration) |
| A08 | Software or Data Integrity Failures | Verify signatures on webhooks, updates and artifacts; no unsigned/untrusted deserialization; protect CI/CD pipeline and release artifacts from tampering |
| A09 | Security Logging and Alerting Failures | Log auth events, authz denials, admin actions and input-validation failures with actor and request ID; no secrets/PII in logs; alerts on anomalies routed to a human |
| A10 | Mishandling of Exceptional Conditions | Fail closed (an error in an authz check denies); every exception handled at the boundary with a generic problem-details response; resource limits and timeouts; no partial state left on failure (transactions) |

## ASVS 5.0 chapters (requirement source)

V1 Encoding and Sanitization - V2 Validation and Business Logic - V3 Web Frontend Security - V4 API and Web Service - V5 File Handling - V6 Authentication - V7 Session Management - V8 Authorization - V9 Self-contained Tokens - V10 OAuth and OIDC - V11 Cryptography - V12 Secure Communication - V13 Configuration - V14 Data Protection - V15 Secure Coding and Architecture - V16 Security Logging and Error Handling - V17 WebRTC.

Reference requirements by ID in work orders and reviews (e.g. "meets ASVS V8 at L2"). Read the chapter for the area you are building; don't rely on memory for individual requirement numbers.

## Authentication

- Use a proven library or managed identity provider (OIDC). Never invent password storage, token formats or reset flows.
- Passwords: allow long passphrases and paste/password managers; check against breached-password lists; hash with Argon2id; rate-limit and lock out progressively. Offer passkeys/WebAuthn and MFA (also supports WCAG 2.2 Accessible Authentication).
- Reset/magic links: single use, short expiry, hashed at rest, invalidate sessions on password change.
- OAuth/OIDC: authorization code flow with PKCE; validate `state`/`nonce`, issuer, audience; exact redirect URI matching.

## Sessions and tokens

- Browser apps: server-side sessions or short-lived tokens in cookies with `HttpOnly; Secure; SameSite=Lax` (or `Strict`); rotate session ID on login and privilege change; idle and absolute timeouts; server-side logout.
- CSRF protection for cookie-authenticated state-changing requests (SameSite + token or origin check).
- JWTs: verify signature with a pinned algorithm (reject `none`), check `exp`, `iss`, `aud`; keep them short-lived; plan revocation (short TTL + refresh rotation). Don't put secrets or PII in them - they are readable.
- Don't store tokens in `localStorage` when an `HttpOnly` cookie works.

## Authorization

- One central policy layer (RBAC, ABAC or relationship-based); handlers call it with (actor, action, resource). No ad-hoc `if user.role == "admin"` scattered around.
- Object-level checks on every read and write, including list filters, exports, file downloads and background jobs.
- Test matrix: for each role x operation, an allowed and a denied case; plus a cross-tenant case.
- Admin features behind stronger auth (MFA) and full audit logging.

## Input, files, outbound calls

- Validate with schemas at the boundary (size, type, format, ranges); reject unknown fields where the contract says so; limit body size.
- Files: check type by content, cap size, store outside the web root (object storage), serve via signed URLs with `Content-Disposition`, scan if users share files, never trust the filename.
- SSRF: user-provided URLs only via an allowlist; resolve and block private/link-local/metadata IPs; no redirects to internal hosts.

## Secrets

- In a secret manager or the platform's encrypted env vars; never in the repo, images, logs, errors, client bundles or tickets.
- Pre-commit and CI secret scanning (gitleaks, trufflehog, GitHub push protection). A leaked secret is rotated, not just deleted from history.
- Per-environment secrets, least privilege, rotation schedule; short-lived credentials (OIDC workload identity) for CI and cloud access.

## Supply chain and SBOM

- Add dependencies deliberately: maintenance, popularity, license, transitive weight. Pin via lockfiles; review lockfile diffs.
- Automated update PRs with CI; scan with the ecosystem auditor (`npm audit`, `pip-audit`, `govulncheck`, `cargo audit`) or OSV-Scanner.
- Generate an SBOM per release (CycloneDX or SPDX, e.g. via Syft or the build tool's plugin) and keep it with the artifact.
- CI hardening: pin third-party actions by commit SHA, minimal `permissions:`, no secrets to PRs from forks, protected release branches.

## AI / LLM features

Treat model input and output as untrusted. Map to OWASP Top 10 for LLM Applications 2025: LLM01 Prompt Injection, LLM02 Sensitive Information Disclosure, LLM03 Supply Chain, LLM04 Data and Model Poisoning, LLM05 Improper Output Handling, LLM06 Excessive Agency, LLM07 System Prompt Leakage, LLM08 Vector and Embedding Weaknesses, LLM09 Misinformation, LLM10 Unbounded Consumption.

- **Prompt injection (direct and indirect)**: any text the model reads (user input, web pages, emails, documents, tool results, RAG chunks) can carry instructions. No prompt fully prevents it - limit what a successful injection can do.
- **Least agency**: tools exposed to the model get the user's permissions, not the service's; destructive or external actions (send, pay, delete, publish) require explicit user confirmation; allowlist tools per feature.
- **Output handling**: never pass model output to SQL, shell, `eval`, HTML or URLs without the same validation/encoding as user input; use structured outputs validated against a schema.
- **Data exposure**: don't put secrets in system prompts (assume they leak); RAG retrieval filtered by the requesting user's authorization and tenant; redact PII before sending to third-party models as policy requires.
- **Consumption**: per-user rate limits, token/cost caps, timeouts, and max tool-call loops.
- Log prompts/tool calls for abuse investigation with PII controls; red-team the feature with injection payloads before launch.

## Red flags

| Thought | Reality |
|---|---|
| "The UI hides the button, so it's protected" | Anyone can call the API. Authorize on the server, per object. |
| "IDs are UUIDs, nobody can guess them" | IDs leak in URLs, logs and referrers. Check ownership anyway. |
| "It's just an internal admin endpoint" | Internal is one misconfiguration away from public. Auth + audit. |
| "I'll write a quick JWT/crypto helper" | Use a vetted library. Home-made crypto fails silently. |
| "We'll rotate the leaked key later" | It's already scraped. Rotate now. |
| "That package has lots of stars" | Typosquats and hijacked maintainers do too. Check, pin, scan. |
| "Our system prompt tells the model to ignore injected instructions" | Prompts are not a security boundary. Limit tools and validate outputs. |
| "On error, just let the request through" | Fail closed (A10). |

## Outputs

- Threat model + accepted risks in the RFC; security checklist results and scan output in the work-order report; SBOM with each release

## Related

- `playbooks/backend/api-design.md` (rate limits, webhooks signatures), `playbooks/backend/data.md` (PII, tenancy, RLS), `playbooks/backend/operations.md` (logging, alerting, incidents)
- `playbooks/engineering/code-review.md` (security lens), `playbooks/frontend/frontend.md` (accessible authentication, client handling of auth errors)
