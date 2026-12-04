# API design

## Purpose / When to use

Design the HTTP contract between frontend (and third parties) and backend, before implementation. Use it in Design (phase 3) for every new or changed endpoint, webhook or public API, and at Gate B (contract freeze). The output is an OpenAPI document in `docs/superskill/contracts/<slug>.openapi.yaml`, started from `templates/api-contract.openapi.yaml`.

```
IRON LAW: CONTRACT FIRST. NO ENDPOINT IS IMPLEMENTED OR CONSUMED BEFORE IT IS IN THE SPEC
WITH EXAMPLES AND ERRORS. THE SPEC, NOT THE CODE, IS THE SOURCE OF TRUTH.
```

## Process

1. **List the operations** from the PRD's user stories (one story often = 1-3 operations). Name resources, not actions.
2. **Write the spec**: paths, parameters, request/response schemas, every status code the client must handle, auth, examples for success and each error.
3. **Lint** it (Spectral or Redocly CLI) and fix all errors.
4. **Run a mock** from it (Prism or equivalent) and let the FE (or PM) click through the main flow.
5. **Review** with the FE consumer and the eng/devex lens (`playbooks/pm/plan-review.md`). Then **freeze** (Gate B): tag the commit or note the hash in the work orders.
6. **Implement to the spec**: generated types/validators on the server; contract tests in CI (below).
7. **Change control**: after freeze, changes go through the PM; additive changes are fine, breaking changes need a version plan.

## OpenAPI version

- **OpenAPI 3.2.0** (published September 2025) adds, among others, a `query` operation (the HTTP QUERY method), `additionalOperations` for other methods, first-class streaming/sequential media types and Server-Sent Events, and a `querystring` parameter location.
- **OpenAPI 3.1** (full JSON Schema 2020-12 alignment) is still the most widely supported by generators, mock servers, linters and gateways.
- Rule: **use 3.1 unless you need a 3.2 feature and every tool in your chain (codegen, mock, lint, docs, gateway) supports 3.2.** Check each tool's changelog; record the choice in an ADR.

## Resource design

- Plural nouns, lowercase, hyphenated: `/projects`, `/projects/{projectId}/members`. Nest at most one level; beyond that, use top-level resources with filters.
- Methods: `GET` read (safe), `POST` create or non-idempotent action, `PUT` full replace (idempotent), `PATCH` partial update (JSON Merge Patch or JSON Patch - pick one), `DELETE` remove (idempotent).
- Actions that don't fit CRUD: a sub-resource (`POST /invoices/{id}/payments`) or a state field, not `/doThing` verbs everywhere.
- Status codes: `200` OK, `201` Created + `Location`, `202` Accepted (async + status URL), `204` No Content, `400` malformed, `401` unauthenticated, `403` forbidden, `404` not found (also for objects the caller may not see), `409` conflict, `412` precondition failed (ETag), `422` validation failed, `429` rate limited, `5xx` server.
- JSON fields in one casing (camelCase is common for JS clients); timestamps ISO 8601 UTC; money as `{ amount: integer minor units, currency: ISO 4217 }`; IDs as opaque strings; enums documented and extensible (clients must tolerate unknown values).
- Optimistic concurrency: return `ETag`; accept `If-Match` on updates -> `412` on mismatch.

## Errors - RFC 9457 Problem Details

RFC 9457 obsoletes RFC 7807. Media type `application/problem+json`; members `type` (URI, defaults to `about:blank`), `title`, `status`, `detail`, `instance`; add extension members as needed.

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

Stable `type` URIs per problem kind (the client switches on `type`, not on `detail` text). Never leak stack traces, SQL or internal hostnames.

## Pagination, filtering, sorting

- **Cursor pagination** by default: `GET /items?limit=50&cursor=<opaque>` -> `{ "data": [...], "nextCursor": "..." | null }`. The cursor encodes the sort key + tie-breaker ID; stable under inserts; uses an index (`WHERE (created_at, id) < ($1, $2) ORDER BY created_at DESC, id DESC`).
- Offset only for small, admin-style tables where "jump to page N" matters.
- Enforce a max `limit`; document the default. Filters as query params (`?status=open&ownerId=...`), sort as `?sort=-createdAt`.

## Idempotency

- `PUT`/`DELETE` are idempotent by definition. For `POST` that creates money movements, orders, emails or other side effects, accept an `Idempotency-Key` request header (IETF httpapi draft, still an Internet-Draft - follow its semantics):
  - Store key + request fingerprint + response for a documented window (e.g. 24 h).
  - Same key, same payload -> return the stored response. Same key, different payload -> `422`. Original still processing -> `409`. Key missing where required -> `400`. Errors as problem details.
- Clients generate keys (UUID) per logical operation and reuse them on retry.

## Versioning and evolution

- Prefer **evolution without versions**: additive changes only (new optional fields, new endpoints, new enum values clients are told to tolerate).
- Breaking change (remove/rename field, change type or meaning, new required input) -> new version: URL major (`/v2/...`) is simplest for public APIs; header/media-type versioning is fine if tooling supports it. Pick one per API and record it in an ADR.
- Deprecate with notice: document it in the spec (`deprecated: true`), send the `Deprecation` (RFC 9745, e.g. `Deprecation: @1767225599`) and `Sunset` (RFC 8594) headers, and track usage before removal.

## Rate limits

- Limit per identity (API key/user/tenant) and per IP for unauthenticated routes; stricter on auth, signup, password reset and expensive endpoints.
- On limit: `429` + `Retry-After` + problem details.
- Communicate quota with headers. Many APIs use `X-RateLimit-Limit/Remaining/Reset`; the IETF `RateLimit` and `RateLimit-Policy` fields are standardizing this but are still an Internet-Draft (parameter names have changed between drafts) - if you adopt them, follow the current draft and document it. Shape in draft-12:

```
RateLimit-Policy: "default";q=100;w=60
RateLimit: "default";a=42;w=60
```

## Webhooks

- Describe them in the spec (`webhooks:` in OpenAPI 3.1+). Payload = event envelope: `id`, `type` (`invoice.paid`), `createdAt`, `data`.
- **Sign every delivery.** Standard Webhooks is a good default: headers `webhook-id`, `webhook-timestamp`, `webhook-signature` (`v1,<base64 HMAC-SHA256 of "id.timestamp.body">`); receivers verify with a constant-time compare and reject stale timestamps (replay protection). Support multiple signatures for secret rotation.
- At-least-once delivery with exponential backoff; receivers dedupe on `webhook-id` and respond `2xx` fast (queue the work).
- Offer a test-send, a delivery log and manual redelivery. Never put secrets or full PII in payloads - send IDs and let the receiver fetch.

## Mocks for the frontend

- **Prism** (`npx @stoplight/prism-cli mock contract.openapi.yaml`) serves examples and validates requests; `--dynamic` generates data from schemas.
- MSW handlers typed from generated types for FE tests (`playbooks/frontend/frontend.md` section 3).
- Put realistic examples in the spec for success, empty, and each error - mocks are only as good as the examples.

## Contract tests

- **Provider side**: validate real responses against the spec in integration tests (response validator middleware in test mode, or a schema assertion helper), and run a property-based fuzzer such as Schemathesis against a test deployment to find 500s and spec violations.
- **Consumer side**: FE uses the generated client (type errors on drift) and runs e2e against the real backend before release. Pact-style consumer-driven contracts are worth it when several independent consumers exist.
- **Breaking-change check in CI**: diff the spec against the main branch (oasdiff or similar) and fail on unapproved breaking changes.

## Checklist (Gate B)

- [ ] Every PRD story maps to operations; every operation has `operationId`, summary, auth, examples
- [ ] All client-relevant status codes documented with problem details schemas
- [ ] List endpoints cursor-paginated with max limit; filters/sorts documented
- [ ] Side-effecting POSTs accept `Idempotency-Key`; updates support `ETag`/`If-Match` where concurrent edits are possible
- [ ] Rate limits and auth documented; webhooks signed and documented
- [ ] Spec lints clean; mock server runs; FE has walked the main flow on the mock
- [ ] OpenAPI version chosen against the toolchain and recorded

## Red flags

| Thought | Reality |
|---|---|
| "I'll write the spec from the code afterwards" | Then the spec documents accidents. Spec first, code to the spec. |
| "Errors are just `{ message }`" | Clients can't branch on prose. Problem details with stable `type`. |
| "Offset pagination is simpler" | It skips and duplicates rows under writes and gets slow. Cursor. |
| "Retries won't happen for this POST" | Networks retry for you. Idempotency key on side effects. |
| "Return 403 so they know it exists" | That leaks existence. 404 for objects the caller can't see. |
| "Just rename the field, it's clearer" | Breaking change. Add the new field, deprecate the old. |
| "Webhook consumers can trust our IPs" | IPs change and spoof. Sign payloads and check timestamps. |

## Outputs

- `docs/superskill/contracts/<slug>.openapi.yaml` (frozen at Gate B), mock command in the RFC, ADR for version/versioning choices

## Related

- `templates/api-contract.openapi.yaml`, `playbooks/frontend/frontend.md`, `playbooks/backend/security.md`, `playbooks/backend/data.md`, `playbooks/pm/plan-review.md`
