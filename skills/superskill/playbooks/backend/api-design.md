# API design (contract-first)

**Purpose:** design every interface the frontend, mobile apps, partners or other modules consume as a written contract *before* implementation, so frontend and backend build in parallel against the same truth.

**When to use:** phase 3 Design; any work order that adds or changes an endpoint, event or webhook; reviews of existing APIs.

## The Iron Law

```
THE CONTRACT IS WRITTEN, REVIEWED AND FROZEN BEFORE EITHER SIDE CODES AGAINST IT.
```

Gate B is the contract freeze. After it, changes go through the PM as a ruling plus a contract version note; both sides are told.

## Process

1. **List operations from the PRD's user stories.** One story usually maps to 1-3 operations. Write them as `VERB /path - who - why`.
2. **Write the OpenAPI document** at `docs/superskill/contracts/<slug>.openapi.yaml` starting from the [template](../../templates/api-contract.openapi.yaml). Version: **OpenAPI 3.1** by default (broadest tooling); **3.2** (released Sept 2025: sequential/streaming media types via `itemSchema`, hierarchical tags, the `QUERY` method) when your generators, mock server and docs tool support it. Check before choosing.
3. **Add examples** for every response: success, empty list, each error. Mocks and docs are only as good as the examples.
4. **Lint** the document (e.g. `npx @redocly/cli lint <file>` or Spectral) - zero errors.
5. **Mock it** so frontend starts now: `npx @stoplight/prism-cli mock docs/superskill/contracts/<slug>.openapi.yaml`.
6. **Generate typed clients** for the frontend (e.g. openapi-typescript + openapi-fetch, orval, or the stack's generator) and server-side types/validators where the stack supports it. Generated code is never hand-edited.
7. **Review** with frontend (does it fit the screens?) and the PM (does it cover the acceptance criteria?) - then freeze at Gate B.
8. **Contract tests** in CI: real responses validate against the document (e.g. Schemathesis, Dredd, or response validation middleware in tests).

## Resource design

- Nouns, plural, kebab-case paths: `/projects/{projectId}/members`. Nesting at most one level; beyond that use filters (`/tasks?projectId=...`).
- Methods with their real semantics: `GET` safe, `PUT` full replace and idempotent, `PATCH` partial (JSON Merge Patch is simplest), `DELETE` idempotent, `POST` create or action.
- Actions that are not CRUD: `POST /invoices/{id}/send` is fine. Don't contort into fake resources.
- IDs are opaque strings in the contract (UUIDv7/ULID/prefixed IDs like `prj_...`), never auto-increment integers exposed publicly.
- Field naming: pick `camelCase` or `snake_case` once for the whole API.
- Timestamps: RFC 3339 / ISO 8601 strings in UTC (`2026-12-04T10:00:00Z`). Money: integer minor units + currency code. Never floats for money.
- Status codes: 200 OK, 201 Created (+ `Location`), 202 Accepted (async job), 204 No Content, 400 malformed, 401 unauthenticated, 403 forbidden, 404 not found (also for "exists but not yours" when hiding existence), 409 conflict, 412 precondition failed (ETag), 422 validation, 429 rate limited, 5xx server.

## Errors: RFC 9457 Problem Details

RFC 9457 obsoletes RFC 7807. Content type `application/problem+json`:

```json
{
  "type": "https://api.example.com/problems/validation",
  "title": "Validation failed",
  "status": 422,
  "detail": "2 fields are invalid",
  "instance": "/projects",
  "errors": [{ "pointer": "/name", "detail": "must not be empty" }]
}
```

- `type` is stable and documented; clients switch on `type`, not on `title`.
- Extension members (like `errors`, `traceId`) are allowed; keep them consistent.
- Never leak stack traces, SQL, or internal hostnames ([security.md](security.md), A10).

## Pagination, filtering, sorting

- **Cursor pagination** by default: `GET /items?limit=50&cursor=<opaque>` -> `{ "data": [...], "nextCursor": "..." | null }`. Stable under inserts; cursors encode the sort key + id.
- Offset pagination only for small, admin-style tables that need "page 7 of 12".
- Always cap `limit` (e.g. max 100) and set a default.
- Filters as query params (`?status=open&assigneeId=...`); sorting `?sort=-createdAt`. Every filter/sort must be backed by an index ([data.md](data.md)).

## Idempotency

- Client-retryable `POST`s (payments, orders, sends) accept an `Idempotency-Key` header (IETF draft "The Idempotency-Key HTTP Header Field" - still a draft, widely used e.g. by Stripe). Store key + request hash + response for a window (e.g. 24 h); replay the stored response on repeat; 409/422 if the same key arrives with a different body.
- `PUT` and `DELETE` must be idempotent by design.

## Concurrency

Use `ETag` + `If-Match` on updates where lost updates matter (documents, settings). Return 412 on mismatch.

## Versioning and evolution

- **Additive changes are free**: new optional fields, new endpoints, new enum values *if* clients were told to tolerate unknown values.
- **Breaking changes** (removing/renaming fields, changing types, tightening validation, changing semantics) need a new version: path (`/v2/`) for public APIs, or a dated header for APIs with many partners. Internal APIs used only by your own frontend: coordinate a deploy instead of versioning.
- Deprecate with the `Deprecation` and `Sunset` headers (RFC 8594 defines `Sunset`) and a date in the docs.
- Record breaking changes in the changelog and an ADR.

## Rate limiting

- Limit per API key/user and per IP for unauthenticated routes; stricter on auth endpoints (login, reset, OTP).
- Respond `429` with `Retry-After`. The `RateLimit`/`RateLimit-Policy` headers are an IETF draft - use them if your gateway supports them, and say in docs they follow the draft.

## Auth in the contract

- Declare `securitySchemes` (cookie session, bearer JWT, OAuth2/OIDC, API key) and apply per operation.
- Document required roles/permissions per operation in `description` or an `x-permissions` extension so reviewers can check object-level authorization.

## Webhooks

OpenAPI 3.1+ has a top-level `webhooks` section - document payloads there.
- **Sign** every delivery: HMAC-SHA256 over `timestamp + "." + body` with a per-endpoint secret; send signature + timestamp headers; receivers reject if the timestamp is older than ~5 minutes (replay protection). The Standard Webhooks spec (standardwebhooks.com) is a good reference format.
- **Deliver at least once** from an outbox; retry with exponential backoff for hours/days; auto-disable endpoints after sustained failure and notify the owner.
- Include an event `id` so receivers can dedupe; payloads are versioned (`type: "invoice.paid"`, `apiVersion`).
- Receiving webhooks: verify signature on the raw body *before* parsing, respond 2xx fast, process async.

## Events (internal or broker)

Document with AsyncAPI or JSON Schema in `contracts/`. Names in past tense (`order.placed`), include `id`, `occurredAt`, `version`, minimal payload or a reference. Consumers are idempotent.

## Streaming

For LLM token streams or progress feeds: Server-Sent Events (`text/event-stream`) is simplest; describe it with OpenAPI 3.2 `itemSchema` where supported, otherwise in `description` with an example. WebSockets only for true bidirectional realtime.

## Contract checklist (Gate B)

- [ ] Every PRD story/acceptance criterion maps to at least one operation.
- [ ] Every operation: `operationId`, summary, auth, request schema, all responses with examples.
- [ ] Errors are Problem Details with a documented `type` list.
- [ ] Lists paginated with a capped `limit`.
- [ ] Retryable creates accept `Idempotency-Key`.
- [ ] No internal IDs, secrets or PII beyond what the screen needs.
- [ ] Lint passes; mock server runs; frontend confirmed it fits the screens.
- [ ] Breaking change? Versioned and in changelog.

## Red flags

| Thought | Reality |
|---|---|
| "Frontend can start, I'll send the API shape later" | They'll guess, and you'll both rewrite. Contract first. |
| "Return the whole DB row, frontend picks what it needs" | Over-exposure (A01) and accidental coupling to your schema. |
| "200 with `{ error: ... }`" | Breaks every client, cache and monitor. Use status codes + Problem Details. |
| "Offset pagination is simpler" | Until rows shift under the user. Cursor by default. |
| "We'll version when we need to" | Then you'll break a client first. Decide the policy now. |
| "Webhook signature is optional" | Unsigned webhooks are an open door. Sign and timestamp. |

## Outputs

- `docs/superskill/contracts/<slug>.openapi.yaml` (+ AsyncAPI/JSON Schema for events).
- Mock command and client generation command in the work orders.
- ADR for versioning policy and auth scheme.

Related: [backend.md](backend.md), [architecture.md](architecture.md), [security.md](security.md), [frontend.md](../frontend/frontend.md), [planning.md](../pm/planning.md), [plan-review.md](../pm/plan-review.md)
