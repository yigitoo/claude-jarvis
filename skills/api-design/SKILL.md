---
name: api-design
description: Use when designing or changing an HTTP endpoint, REST resource, webhook or public API, writing or freezing an OpenAPI contract (Gate B), choosing status codes, error formats, pagination, idempotency, versioning, deprecation or rate-limit headers, giving the frontend a mock server, or when a client and server disagree about a response shape - gives contract-first process, conventions with current standards, and contract-test wiring.
---

# API Design

## Overview

The OpenAPI document is the product boundary between frontend, third parties and backend. Write it first, with examples and errors, mock it, freeze it, then implement and test against it.

**Core principle:** the spec, not the code, is the source of truth. Code that disagrees with the spec is the bug.

## When to Use

- Any new or changed endpoint, webhook or public API (Design phase, phase 3)
- Gate B contract freeze
- Decisions about errors, pagination, filtering, idempotency, concurrency, versioning, deprecation, rate limits
- The FE needs to start before the backend exists (mock server)
- Contract drift: FE and BE disagree, generated client and server types diverge

**When NOT to use:**
- Internal function signatures inside one module (`backend-architecture`)
- GraphQL or gRPC schemas: the principles (contract first, stable errors, pagination, idempotency, evolution) carry over; the OpenAPI specifics do not
- Database schema (`data-modeling`)

## The Iron Law

```
CONTRACT FIRST. NO ENDPOINT IS IMPLEMENTED OR CONSUMED BEFORE IT IS IN THE SPEC
WITH EXAMPLES AND ERRORS. AFTER GATE B, THE SPEC CHANGES ONLY THROUGH THE PM.
```

## Process

Create a todo per step.

1. **List operations** from the PRD user stories (one story is usually 1-3 operations). Name resources, not actions.
2. **Write the spec** in `docs/superskill/contracts/<slug>.openapi.yaml`, starting from `../superskill/templates/api-contract.openapi.yaml`: paths, parameters, request/response schemas, every status code the client must handle, security scheme, `operationId`, and examples for success, empty and each error.
3. **Lint** with Spectral or Redocly CLI; fix every error. Ruleset: `references/contract-testing.md`.
4. **Mock** it (Prism) and let the FE or PM click through the main flow on the mock.
5. **Review** with the FE consumer and the `plan-review` skill (engineering/devex lens).
6. **Freeze** at Gate B: tag the commit or record the spec hash in each work order.
7. **Implement to the spec:** generated types/validators on the server; contract tests in CI.
8. **Change control:** after freeze, changes go to the PM; additive changes are fine; breaking changes need a version plan and the CI breaking-change check must be explicitly approved.

## OpenAPI Version

- **OpenAPI 3.2.0** (September 2025) adds, among others, a `query` operation (HTTP QUERY method), `additionalOperations` for other methods, first-class sequential/streaming media types including Server-Sent Events, and a `querystring` parameter location.
- **OpenAPI 3.1** (full JSON Schema 2020-12 alignment) is still the most widely supported by generators, mock servers, linters and gateways.
- **Rule:** use 3.1 unless you need a 3.2 feature **and** every tool in the chain (codegen, mock, lint, docs, gateway) supports 3.2. Check each tool's changelog; record the choice in an ADR.

## Resource Conventions

- Plural, lowercase, hyphenated nouns: `/projects`, `/projects/{projectId}/members`. Nest at most one level; beyond that, top-level resources with filters.
- Methods: `GET` read (safe), `POST` create or non-idempotent action, `PUT` full replace (idempotent), `PATCH` partial update (pick JSON Merge Patch RFC 7396 or JSON Patch RFC 6902 - one per API), `DELETE` remove (idempotent).
- Non-CRUD actions: a sub-resource (`POST /invoices/{id}/payments`) or a state transition field, not `/doThing` verbs.
- JSON field casing consistent (camelCase for JS clients); timestamps ISO 8601 UTC; money `{ "amount": 1999, "currency": "EUR" }` (integer minor units, ISO 4217); IDs opaque strings; enums documented as extensible (clients must tolerate unknown values).
- Optimistic concurrency: return `ETag`; accept `If-Match` on updates -> `412` on mismatch; `428 Precondition Required` if you require it and it is missing.

### Status codes

| Code | Use |
|---|---|
| 200 | OK with body |
| 201 | Created + `Location` header |
| 202 | Accepted for async processing + status URL |
| 204 | Success, no body |
| 400 | Malformed request (unparseable, wrong types, missing required header) |
| 401 | Not authenticated (+ `WWW-Authenticate`) |
| 403 | Authenticated but not allowed for an action on something the caller may know exists |
| 404 | Not found - **also for objects the caller may not see** (never leak existence) |
| 409 | Conflict with current state (duplicate, wrong state transition, idempotent request in flight) |
| 412 | `If-Match` precondition failed |
| 415 | Unsupported media type |
| 422 | Well-formed but semantically invalid (validation) |
| 429 | Rate limited + `Retry-After` |
| 500/502/503/504 | Server/upstream failures; 503 + `Retry-After` for load shedding |

## Errors - RFC 9457 Problem Details

RFC 9457 obsoletes RFC 7807. Media type `application/problem+json`; members `type` (URI, defaults to `about:blank`), `title`, `status`, `detail`, `instance`; extension members allowed.

```json
{
  "type": "https://api.example.com/problems/validation-error",
  "title": "Your request is not valid.",
  "status": 422,
  "detail": "2 fields failed validation.",
  "instance": "/projects",
  "errors": [{ "pointer": "#/name", "detail": "must not be empty" }],
  "traceId": "4bf92f3577b34da6a3ce929d0e0e4736"
}
```

Stable `type` URIs per problem kind; clients switch on `type`, never on `detail`. Never leak stack traces, SQL, internal hostnames or whether an account exists. Reusable schema: `references/openapi-cookbook.md`.

## Pagination, Filtering, Sorting

- **Cursor pagination by default:** `GET /items?limit=50&cursor=<opaque>` -> `{ "data": [...], "nextCursor": "..." | null }`. The cursor encodes the sort key + a tie-breaker ID, is stable under inserts and uses an index: `WHERE (created_at, id) < ($1, $2) ORDER BY created_at DESC, id DESC LIMIT $3`.
- Offset only for small admin tables where "jump to page N" matters.
- Enforce a max `limit`, document the default. Filters as query params (`?status=open&ownerId=...`), sort as `?sort=-createdAt` with an allowlist of sortable fields (each needs an index).
- Cursors are opaque (base64url of JSON) and, if they embed anything sensitive, signed or encrypted.

## Idempotency

- `PUT`/`DELETE` are idempotent by definition. For `POST` that moves money, creates orders, sends messages or triggers other side effects, accept an `Idempotency-Key` header. It is still an IETF Internet-Draft (draft-ietf-httpapi-idempotency-key-header); follow its semantics:
  - Store key + request fingerprint + response for a documented window (e.g. 24 h), scoped per client/tenant.
  - Same key, same payload -> replay the stored response. Same key, different payload -> `422`. Original still processing -> `409`. Key missing where required -> `400`. All as problem details.
- Clients generate a key (UUID) per logical operation and reuse it on every retry of that operation.

Server-side implementation with SQL: `references/openapi-cookbook.md`.

## Versioning, Evolution, Deprecation

- Prefer **evolution without versions:** additive changes only (new optional fields, new endpoints, new enum values clients tolerate).
- Breaking change (remove/rename a field, change type or meaning, new required input, tighter validation) -> new version. URL major (`/v2/...`) is simplest for public APIs; header/media-type versioning is fine if the tooling supports it. One scheme per API, recorded in an ADR.
- Deprecate with notice: `deprecated: true` in the spec, the `Deprecation` response header (RFC 9745, a structured date, e.g. `Deprecation: @1767225599`), the `Sunset` header (RFC 8594, HTTP-date, must not be earlier than the deprecation date), and a `Link` with `rel="deprecation"` to docs. Track usage per client before removal.

## Rate Limits

- Per identity (API key/user/tenant) and per IP for unauthenticated routes; stricter on login, signup, password reset, search, export and LLM endpoints.
- On limit: `429` + `Retry-After` + problem details.
- Quota headers: many APIs use `X-RateLimit-Limit/Remaining/Reset`. The IETF `RateLimit` and `RateLimit-Policy` fields are still an Internet-Draft and parameter names have changed between drafts; if you adopt them, follow the current draft and document the version. Shape in draft-12:

```
RateLimit-Policy: "default";q=100;w=60
RateLimit: "default";a=42;w=60
```

(`q` = quota, `w` = window seconds, `a` = available; earlier drafts used other names. Check the current draft before shipping.)

## Webhooks

- Describe them in the spec (`webhooks:` in OpenAPI 3.1+). Payload is an event envelope: `id`, `type` (`invoice.paid`), `createdAt`, `data`.
- **Sign every delivery.** Standard Webhooks is a good default: headers `webhook-id`, `webhook-timestamp`, `webhook-signature` (`v1,<base64 HMAC-SHA256 of "id.timestamp.body">`). Receivers verify with a constant-time compare and reject stale timestamps (replay protection). Support multiple signatures during secret rotation.
- At-least-once delivery with exponential backoff; receivers dedupe on `webhook-id` and return `2xx` fast (queue the work).
- Offer test-send, a delivery log and manual redelivery. Never put secrets or full PII in payloads - send IDs and let the receiver fetch with its own credentials.
- Outbound delivery to customer URLs is an SSRF surface: allowlist schemes, block private ranges (`security-hardening`).

Sender and receiver code: `references/openapi-cookbook.md`.

## Mocks for the Frontend

- **Prism:** `npx @stoplight/prism-cli mock docs/superskill/contracts/<slug>.openapi.yaml` serves examples and validates requests; `--dynamic` generates data from schemas.
- MSW handlers typed from generated types for FE tests (`frontend-architecture`).
- Realistic examples for success, empty and each error - mocks are only as good as the examples.

## Contract Tests

- **Provider:** validate real responses against the spec in integration tests (response-validator middleware in test mode, or a schema assertion helper); run Schemathesis against a test deployment to find 5xx and spec violations.
- **Consumer:** FE uses the generated client (type errors on drift) and runs e2e against the real backend before release. Pact-style consumer-driven contracts pay off with several independent consumers.
- **Breaking-change check in CI:** diff the spec against main (oasdiff) and fail on unapproved breaking changes.

CI snippets: `references/contract-testing.md`.

## Worked Example: "Let users refund a payment"

<Bad>
```
POST /refundPayment   body: { paymentId, amount }   -> 200 { success: true } or 500 { message }
```
Verb URL; no idempotency (a retried request refunds twice); float-or-string amount unspecified; errors as prose; no 404/409/422 contract; FE cannot distinguish "already refunded" from "server down".
</Bad>

<Good>
```
POST /payments/{paymentId}/refunds
Headers: Idempotency-Key (required), Authorization
Body: { "amount": { "amount": 500, "currency": "EUR" }, "reason": "requested_by_customer" }
201 + Location: /refunds/{refundId}  -> Refund
404 problem: payment not found or not visible
409 problem type .../refund-exceeds-captured | .../idempotency-in-progress
422 problem type .../validation-error (errors[].pointer)
429 problem + Retry-After
```
With examples for each response in the spec, a Prism mock the FE uses on day one, and a contract test asserting each documented response.
</Good>

## Gate B Checklist

- [ ] Every PRD story maps to operations; each has `operationId`, summary, security, examples
- [ ] All client-relevant status codes documented with problem-details schemas and stable `type`s
- [ ] Lists cursor-paginated with max limit; filters/sorts documented and allowlisted
- [ ] Side-effecting POSTs accept `Idempotency-Key`; `ETag`/`If-Match` where concurrent edits happen
- [ ] Rate limits and auth documented; webhooks signed, versioned and documented
- [ ] Spec lints clean; mock runs; FE walked the main flow on the mock
- [ ] OpenAPI version chosen against the toolchain and recorded in an ADR
- [ ] Breaking-change check wired in CI

## Common Rationalizations

| Excuse | Reality |
|---|---|
| "I'll write the spec from the code afterwards" | Then the spec documents accidents. Spec first. |
| "Errors are just `{ message }`" | Clients cannot branch on prose. Problem details with stable `type`. |
| "Offset pagination is simpler" | It skips and duplicates rows under writes and gets slow. Cursor. |
| "Retries won't happen for this POST" | Proxies, SDKs and users retry for you. Idempotency key on side effects. |
| "Return 403 so they know it exists" | That leaks existence. 404 for objects the caller cannot see. |
| "Just rename the field, it's clearer" | Breaking change. Add the new field, deprecate the old. |
| "Webhook consumers can trust our IPs" | IPs change and are spoofed. Sign payloads and check timestamps. |
| "The mock can come later" | Then FE waits for BE and the contract is never exercised before code. |

## Red Flags - STOP

- Implementing an endpoint not in the spec, or a field not in the schema
- An error response without a `type`
- An unbounded list endpoint
- A money-moving POST without idempotency
- A webhook without a signature or timestamp check
- Changing a frozen spec without a PM decision
- oasdiff reports a breaking change and someone wants to "just merge"

## Quick Reference

| Topic | Rule |
|---|---|
| Spec version | OpenAPI 3.1 unless 3.2 needed and supported end to end |
| Errors | RFC 9457, `application/problem+json`, stable `type` |
| Pagination | Cursor, max limit, index-backed sort |
| Side-effecting POST | `Idempotency-Key` (IETF draft semantics) |
| Concurrency | `ETag` + `If-Match` -> 412 |
| Deprecation | `Deprecation` (RFC 9745) + `Sunset` (RFC 8594) + docs link |
| Rate limit | 429 + `Retry-After` + problem details |
| Webhooks | Standard Webhooks signatures, dedupe on id, fast 2xx |
| Mock | Prism from the spec |
| CI | Lint, response validation, Schemathesis, oasdiff |

## Integration

- **Before:** `writing-prds` (stories), `backend-architecture` (operations per module), `threat-modeling` (attack surface per operation)
- **After:** `frontend-architecture` (consumes the frozen contract and mock), `test-driven-development` (contract tests first), `security-hardening` (auth, rate limits, SSRF on webhook URLs), `data-modeling` (indexes for cursor sorts)
- **Review:** `plan-review`, `code-review`
- **Shared assets:** `../superskill/templates/api-contract.openapi.yaml`, `../superskill/templates/adr.md`, `../superskill/templates/rfc.md`
- **References:** `references/openapi-cookbook.md` (full YAML for problem details, pagination, idempotency, concurrency, rate limits, deprecation, webhooks with server code), `references/contract-testing.md` (Spectral rules, oasdiff and Schemathesis CI, response validation, consumer checks)

Rationalization-table and red-flag format adapted from obra/superpowers test-driven-development (MIT).
