# OpenAPI Cookbook

Copy-ready snippets for OpenAPI 3.1. Paste into `docs/superskill/contracts/<slug>.openapi.yaml` (started from `../superskill/templates/api-contract.openapi.yaml`) and adapt names. Every snippet has been kept tool-neutral (Spectral, Redocly, Prism, Schemathesis and oasdiff all accept 3.1).

## 1. Skeleton with shared components

```yaml
openapi: 3.1.0
info:
  title: Billing API
  version: 1.0.0
servers:
  - url: https://api.example.com/v1
security:
  - bearerAuth: []
paths: {}
components:
  securitySchemes:
    bearerAuth: { type: http, scheme: bearer, bearerFormat: JWT }
    sessionCookie: { type: apiKey, in: cookie, name: __Host-session }
  parameters:
    Limit:
      name: limit
      in: query
      schema: { type: integer, minimum: 1, maximum: 100, default: 25 }
    Cursor:
      name: cursor
      in: query
      description: Opaque cursor from a previous response's nextCursor.
      schema: { type: string, maxLength: 512 }
    IdempotencyKey:
      name: Idempotency-Key
      in: header
      required: true
      description: Client-generated unique key (UUID) per logical operation; reuse on retry.
      schema: { type: string, minLength: 16, maxLength: 128 }
    IfMatch:
      name: If-Match
      in: header
      required: true
      schema: { type: string }
  headers:
    RetryAfter:
      description: Seconds to wait before retrying.
      schema: { type: integer, minimum: 0 }
    ETag:
      schema: { type: string }
    Location:
      schema: { type: string, format: uri-reference }
  schemas:
    Money:
      type: object
      required: [amount, currency]
      properties:
        amount: { type: integer, description: Integer minor units (cents). }
        currency: { type: string, pattern: '^[A-Z]{3}$', description: ISO 4217 code. }
    Id:
      type: string
      description: Opaque identifier. Do not parse.
      examples: ["inv_01JD3ZK7Y8Q4R9W2XG5H6M1N0P"]
```

## 2. Problem details (RFC 9457)

```yaml
components:
  schemas:
    Problem:
      type: object
      required: [type, title, status]
      properties:
        type: { type: string, format: uri-reference, default: "about:blank" }
        title: { type: string }
        status: { type: integer, minimum: 100, maximum: 599 }
        detail: { type: string }
        instance: { type: string, format: uri-reference }
        traceId: { type: string }
      additionalProperties: true          # extension members are allowed
    ValidationProblem:
      allOf:
        - $ref: '#/components/schemas/Problem'
        - type: object
          required: [errors]
          properties:
            errors:
              type: array
              items:
                type: object
                required: [pointer, detail]
                properties:
                  pointer: { type: string, description: JSON Pointer into the request body. }
                  detail: { type: string }
  responses:
    NotFound:
      description: Not found, or not visible to the caller.
      content:
        application/problem+json:
          schema: { $ref: '#/components/schemas/Problem' }
          example:
            type: https://api.example.com/problems/not-found
            title: Resource not found.
            status: 404
    ValidationFailed:
      description: Semantically invalid request.
      content:
        application/problem+json:
          schema: { $ref: '#/components/schemas/ValidationProblem' }
          example:
            type: https://api.example.com/problems/validation-error
            title: Your request is not valid.
            status: 422
            errors: [{ pointer: "#/amount/amount", detail: "must be greater than 0" }]
    RateLimited:
      description: Too many requests.
      headers:
        Retry-After: { $ref: '#/components/headers/RetryAfter' }
      content:
        application/problem+json:
          schema: { $ref: '#/components/schemas/Problem' }
    Unauthorized:
      description: Not authenticated.
      content:
        application/problem+json:
          schema: { $ref: '#/components/schemas/Problem' }
```

Server helper (TS):

```ts
export function problem(reply: FastifyReply, status: number, type: string, title: string, extra: object = {}) {
  return reply.code(status).type("application/problem+json").send({
    type: `https://api.example.com/problems/${type}`, title, status,
    instance: reply.request.url, traceId: currentTraceId(), ...extra,
  });
}
// Global error handler: unknown errors -> 500 generic body, details only in logs.
```

## 3. Cursor-paginated list

```yaml
paths:
  /invoices:
    get:
      operationId: listInvoices
      summary: List invoices, newest first.
      parameters:
        - $ref: '#/components/parameters/Limit'
        - $ref: '#/components/parameters/Cursor'
        - name: status
          in: query
          schema: { type: string, enum: [draft, open, paid, void] }
        - name: sort
          in: query
          schema: { type: string, enum: [-createdAt, createdAt, -dueDate, dueDate], default: -createdAt }
      responses:
        '200':
          description: A page of invoices.
          content:
            application/json:
              schema:
                type: object
                required: [data, nextCursor]
                properties:
                  data: { type: array, items: { $ref: '#/components/schemas/Invoice' } }
                  nextCursor: { type: [string, 'null'] }
              examples:
                page: { value: { data: [{ id: inv_01, status: open }], nextCursor: "eyJjIjoiMjAyNi0xMS0yMFQxMDowMDowMFoiLCJpIjoiaW52XzAxIn0" } }
                empty: { value: { data: [], nextCursor: null } }
        '401': { $ref: '#/components/responses/Unauthorized' }
        '422': { $ref: '#/components/responses/ValidationFailed' }
```

Server side:

```ts
const enc = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
const dec = (s: string) => CursorSchema.parse(JSON.parse(Buffer.from(s, "base64url").toString())); // validate!

const after = q.cursor ? dec(q.cursor) : null;
const rows = await db.execute(sql`
  SELECT id, status, created_at FROM billing.invoices
  WHERE tenant_id = ${tenantId}
    ${q.status ? sql`AND status = ${q.status}` : sql``}
    ${after ? sql`AND (created_at, id) < (${after.c}, ${after.i})` : sql``}
  ORDER BY created_at DESC, id DESC
  LIMIT ${q.limit + 1}`);                  // fetch one extra to know if there is a next page
const page = rows.slice(0, q.limit);
const last = page.at(-1);
return { data: page.map(toDto), nextCursor: rows.length > q.limit && last ? enc({ c: last.created_at, i: last.id }) : null };
// Index: (tenant_id, created_at DESC, id DESC) - see data-modeling references/postgres-indexing.md
```

## 4. Idempotent create

```yaml
paths:
  /payments/{paymentId}/refunds:
    post:
      operationId: createRefund
      parameters:
        - name: paymentId
          in: path
          required: true
          schema: { $ref: '#/components/schemas/Id' }
        - $ref: '#/components/parameters/IdempotencyKey'
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [amount]
              additionalProperties: false
              properties:
                amount: { $ref: '#/components/schemas/Money' }
                reason: { type: string, enum: [requested_by_customer, duplicate, fraudulent] }
      responses:
        '201':
          description: Refund created (or replayed for the same key and payload).
          headers:
            Location: { $ref: '#/components/headers/Location' }
          content:
            application/json:
              schema: { $ref: '#/components/schemas/Refund' }
        '400': { description: Missing Idempotency-Key, content: { application/problem+json: { schema: { $ref: '#/components/schemas/Problem' } } } }
        '404': { $ref: '#/components/responses/NotFound' }
        '409': { description: Same key still processing, or refund exceeds captured amount, content: { application/problem+json: { schema: { $ref: '#/components/schemas/Problem' } } } }
        '422': { $ref: '#/components/responses/ValidationFailed' }
        '429': { $ref: '#/components/responses/RateLimited' }
```

Server side storage:

```sql
CREATE TABLE platform.idempotency_keys (
  tenant_id    uuid NOT NULL,
  key          text NOT NULL,
  fingerprint  text NOT NULL,             -- sha256 of method + path + canonical body
  status       text NOT NULL CHECK (status IN ('processing','done')),
  response_code int,
  response_body jsonb,
  created_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, key)
);
```

```ts
async function withIdempotency(tenantId: string, key: string | undefined, fp: string, run: () => Promise<{ code: number; body: unknown }>) {
  if (!key) throw problemError(400, "idempotency-key-missing", "Idempotency-Key header is required.");
  const claimed = await db.execute(sql`
    INSERT INTO platform.idempotency_keys (tenant_id, key, fingerprint, status)
    VALUES (${tenantId}, ${key}, ${fp}, 'processing')
    ON CONFLICT DO NOTHING RETURNING key`);
  if (claimed.length === 0) {
    const [row] = await db.execute(sql`SELECT * FROM platform.idempotency_keys WHERE tenant_id = ${tenantId} AND key = ${key}`);
    if (row.fingerprint !== fp) throw problemError(422, "idempotency-key-reused", "Key was used with a different payload.");
    if (row.status === "processing") throw problemError(409, "idempotency-in-progress", "Original request still processing.");
    return { code: row.response_code, body: row.response_body };      // replay
  }
  try {
    const res = await run();
    await db.execute(sql`UPDATE platform.idempotency_keys SET status='done', response_code=${res.code}, response_body=${JSON.stringify(res.body)} WHERE tenant_id=${tenantId} AND key=${key}`);
    return res;
  } catch (e) {
    await db.execute(sql`DELETE FROM platform.idempotency_keys WHERE tenant_id=${tenantId} AND key=${key}`); // allow a clean retry
    throw e;
  }
}
// Purge rows older than the documented window (e.g. 24 h) on a schedule.
```

Best: perform the business write and the `status='done'` update in the same transaction.

## 5. Optimistic concurrency

```yaml
  /projects/{projectId}:
    patch:
      operationId: updateProject
      parameters:
        - { name: projectId, in: path, required: true, schema: { $ref: '#/components/schemas/Id' } }
        - $ref: '#/components/parameters/IfMatch'
      requestBody:
        content:
          application/merge-patch+json:
            schema: { $ref: '#/components/schemas/ProjectPatch' }
      responses:
        '200':
          headers: { ETag: { $ref: '#/components/headers/ETag' } }
          description: Updated.
          content: { application/json: { schema: { $ref: '#/components/schemas/Project' } } }
        '412': { description: ETag mismatch - reload and retry, content: { application/problem+json: { schema: { $ref: '#/components/schemas/Problem' } } } }
        '428': { description: If-Match required, content: { application/problem+json: { schema: { $ref: '#/components/schemas/Problem' } } } }
```

```sql
UPDATE projects SET name = $1, version = version + 1
WHERE id = $2 AND tenant_id = $3 AND version = $4   -- $4 parsed from If-Match: "W/\"v7\"" -> 7
RETURNING version;                                  -- 0 rows -> 412 (or 404 if the row is not visible)
```

## 6. Rate-limit and deprecation headers

```yaml
components:
  headers:
    RateLimitPolicy:
      description: IETF draft-ietf-httpapi-ratelimit-headers (record the draft version you follow).
      schema: { type: string, examples: ['"default";q=100;w=60'] }
    RateLimit:
      schema: { type: string, examples: ['"default";a=42;w=60'] }
    Deprecation:
      description: RFC 9745 structured date (Unix seconds prefixed with @).
      schema: { type: string, examples: ['@1767225599'] }
    Sunset:
      description: RFC 8594 HTTP-date; not earlier than the Deprecation date.
      schema: { type: string, examples: ['Wed, 30 Jun 2027 23:59:59 GMT'] }
paths:
  /v1/legacy-reports:
    get:
      deprecated: true
      responses:
        '200':
          description: OK (deprecated; use /v2/reports).
          headers:
            Deprecation: { $ref: '#/components/headers/Deprecation' }
            Sunset: { $ref: '#/components/headers/Sunset' }
```

## 7. Webhooks (Standard Webhooks signing)

```yaml
webhooks:
  invoicePaid:
    post:
      summary: Sent when an invoice is paid.
      parameters:
        - { name: webhook-id, in: header, required: true, schema: { type: string } }
        - { name: webhook-timestamp, in: header, required: true, schema: { type: integer, description: Unix seconds } }
        - { name: webhook-signature, in: header, required: true, schema: { type: string, description: 'Space-separated list of "v1,<base64>"' } }
      requestBody:
        content:
          application/json:
            schema:
              type: object
              required: [id, type, createdAt, data]
              properties:
                id: { type: string }
                type: { type: string, const: invoice.paid }
                createdAt: { type: string, format: date-time }
                data: { type: object, properties: { invoiceId: { $ref: '#/components/schemas/Id' } } }
      responses:
        '2XX': { description: Received. Any non-2xx triggers retries with backoff. }
```

Sender:

```ts
import { createHmac } from "node:crypto";
// secret stored as "whsec_<base64>"; sign with the decoded bytes
function sign(secret: string, id: string, ts: number, body: string) {
  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  return "v1," + createHmac("sha256", key).update(`${id}.${ts}.${body}`).digest("base64");
}
```

Receiver:

```ts
import { createHmac, timingSafeEqual } from "node:crypto";
export function verifyWebhook(secrets: string[], h: Record<string, string>, rawBody: string, toleranceSec = 300) {
  const id = h["webhook-id"], ts = Number(h["webhook-timestamp"]);
  if (!id || !Number.isFinite(ts) || Math.abs(Date.now() / 1000 - ts) > toleranceSec) return false; // replay window
  const given = (h["webhook-signature"] ?? "").split(" ").filter((s) => s.startsWith("v1,")).map((s) => Buffer.from(s.slice(3), "base64"));
  for (const secret of secrets) {                                   // several secrets during rotation
    const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
    const expected = createHmac("sha256", key).update(`${id}.${ts}.${rawBody}`).digest();
    if (given.some((g) => g.length === expected.length && timingSafeEqual(g, expected))) return true;
  }
  return false;
}
// Verify on the RAW body (before JSON parsing), then dedupe on webhook-id, enqueue, return 204.
```

The official Standard Webhooks libraries exist for most languages; prefer them over hand-rolled code.

## 8. Spectral ruleset

```yaml
# .spectral.yaml
extends: ["spectral:oas"]
rules:
  operation-operationId: error
  operation-tags: warn
  oas3-valid-media-example: error
  error-responses-are-problem-json:
    description: 4xx/5xx responses use application/problem+json
    given: "$.paths[*][*].responses[?(@property >= '400')].content"
    then: { field: "application/problem+json", function: truthy }
    severity: error
  list-has-limit:
    description: GET collection endpoints declare a limit parameter
    given: "$.paths[?(!@property.match(/\\}$/))].get"
    then: { field: parameters, function: truthy }
    severity: warn
```

## 9. CI wiring

```yaml
# .github/workflows/contract.yml (excerpt; pin actions by SHA in real use)
jobs:
  contract:
    runs-on: ubuntu-latest
    permissions: { contents: read }
    steps:
      - uses: actions/checkout@<sha>
        with: { fetch-depth: 0 }
      - run: npx @stoplight/spectral-cli lint docs/superskill/contracts/*.openapi.yaml --fail-severity=error
      - name: Breaking-change check against main
        run: |
          git show origin/main:docs/superskill/contracts/billing.openapi.yaml > /tmp/base.yaml
          docker run --rm -v /tmp:/base -v "$PWD":/head tufin/oasdiff breaking /base/base.yaml /head/docs/superskill/contracts/billing.openapi.yaml --fail-on ERR
      - run: npm test -- --project contract     # response validation against the spec
  fuzz:
    needs: contract
    runs-on: ubuntu-latest
    steps:
      - run: pipx run schemathesis run docs/superskill/contracts/billing.openapi.yaml --url "$STAGING_URL" --checks all
```

Check current CLI flags of oasdiff and Schemathesis before pinning; both evolve.

## 10. Response validation in tests

```ts
import OpenAPIResponseValidator from "openapi-response-validator"; // or ajv + a spec loader
import spec from "../docs/superskill/contracts/billing.openapi.json";

export function expectMatchesSpec(path: string, method: string, res: { status: number; body: unknown }) {
  const op = spec.paths[path][method];
  const v = new OpenAPIResponseValidator({ responses: op.responses, components: spec.components });
  const errors = v.validateResponse(res.status, res.body);
  expect(errors).toBeUndefined();
}
```

Any library that validates against JSON Schema 2020-12 works; check it supports OpenAPI 3.1 before adopting.
