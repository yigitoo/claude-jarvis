# Backend - overview and checklist

**Purpose:** build the server side of the product - domain, data, APIs, auth, jobs, operations - so it is correct, secure, observable and boring to run. Stack-agnostic: the principles hold for Node, Go, Python, Rust, JVM or Elixir; examples lean TypeScript.

**When to use:** any work order with `role: backend`; any request about APIs, databases, auth, background jobs, performance, infrastructure, or deploys. Open this file first, then the specific playbook below.

## The Iron Law

```
NO ENDPOINT WITHOUT A CONTRACT. NO MIGRATION WITHOUT A ROLLBACK STORY. NO DEPLOY WITHOUT TELEMETRY.
```

The frontend builds against the contract, not against your code. Data outlives code. Production problems you cannot see, you cannot fix.

## Which playbook

| Situation | Open |
|---|---|
| Greenfield, or "what should we build this in?" | [stack-selection.md](stack-selection.md) |
| Shape of the system, module boundaries, queues, caching, "should we split this?" | [architecture.md](architecture.md) |
| Any HTTP/RPC/event interface the frontend or a third party consumes | [api-design.md](api-design.md) |
| Tables, schemas, migrations, indexes, tenancy, backups | [data.md](data.md) |
| Auth, permissions, secrets, input handling, dependencies, AI features | [security.md](security.md) |
| Logs, metrics, traces, SLOs, CI/CD, deploys, incidents | [operations.md](operations.md) |

## Process for a backend work order

1. **Read the project.** Run `node <skill-dir>/scripts/detect-stack.mjs` (language, framework, DB/ORM, Docker, CI). Read the user's CLAUDE.md/AGENTS.md, the existing module layout, test setup and migration tool. Their conventions win.
2. **Read the order.** Work order, linked PRD section, linked contract (`docs/superskill/contracts/*.openapi.yaml`). If the contract does not cover what the order asks, stop and send `NEEDS_CONTEXT` to the PM - do not invent fields.
3. **Model first.** Write down entities, invariants, and who may do what (authorization rules) before handlers. Invariants become tests.
4. **Test first** ([tdd.md](../engineering/tdd.md)). Order of tests: domain rules (unit) -> data access against a real database (integration, containers or a local instance) -> handler against the contract (contract tests). Mock external services at the boundary, never your own database.
5. **Implement in layers:** handler (parse, authn, validate against schema) -> service (authz, business rules, transactions) -> repository (queries). Keep framework types out of the domain.
6. **Migrations** follow expand/contract ([data.md](data.md)). Every migration is reviewed for locks and run against a copy of realistic data size when tables are large.
7. **Instrument** - structured logs with request ID, a span per external call, RED metrics per route ([operations.md](operations.md)).
8. **Verify** ([verification.md](../engineering/verification.md)): tests, type check, lint, contract test (responses validate against the OpenAPI document), migration up and down on a fresh DB. Paste output.
9. **Report** with DONE / DONE_WITH_CONCERNS / BLOCKED / NEEDS_CONTEXT, files changed, evidence, follow-ups.

## Definition of Done - backend

- [ ] Every new or changed operation is in the contract; responses validate against it.
- [ ] Errors use RFC 9457 Problem Details (`application/problem+json`) with stable `type` URIs.
- [ ] Inputs validated at the edge with a schema (same schema source as the contract where possible).
- [ ] Authorization checked in the service layer for every operation, including "list" and "by id" (object-level checks).
- [ ] No N+1 queries on list endpoints; list endpoints are paginated and bounded.
- [ ] Writes that clients may retry are idempotent (idempotency key or natural key).
- [ ] Migrations are reversible or have a documented forward-fix; no long table locks.
- [ ] Secrets come from the environment/secret manager; none in code, logs or error bodies.
- [ ] Logs are structured, carry a request/trace ID, and contain no tokens, passwords or full PII.
- [ ] New external calls have timeouts, retries with backoff + jitter where safe, and a span.
- [ ] Tests: unit for rules, integration for queries, contract for handlers; failure paths covered.
- [ ] Runbook note or README update if the change adds a job, queue, env var or cron.

## Defaults (when the project has none)

| Concern | Default | Why |
|---|---|---|
| Architecture | Modular monolith | One deploy, clear module seams, split later if numbers demand it |
| Database | PostgreSQL | Relational integrity, JSONB, full-text, mature tooling everywhere |
| API style | REST + OpenAPI (3.1, or 3.2 where tooling supports it) | Typed clients, mocks, docs from one file |
| Errors | RFC 9457 Problem Details | Standard, machine-readable |
| Auth | Managed provider or framework-native sessions; OIDC for SSO | Do not hand-roll crypto or password storage |
| Jobs | DB-backed queue or the platform's queue; outbox for events | Fewer moving parts than a broker on day one |
| Telemetry | OpenTelemetry SDK -> any OTLP backend | Vendor-neutral |
| Config | 12-factor: env vars, validated at boot | Same build in every environment |

## Handoff to frontend

Backend owns the contract; frontend owns the experience. Before Gate B (contract freeze):
- Publish the OpenAPI document with examples for every response, including errors and empty lists.
- Provide a mock server command (`npx @stoplight/prism-cli mock docs/superskill/contracts/<slug>.openapi.yaml`) so frontend starts the same day.
- Agree on auth flow (cookie session vs bearer token), pagination shape, and error `type` list.
After the freeze, contract changes go through the PM as a ruling and a contract version bump.

## Red flags

| Thought | Reality |
|---|---|
| "I'll add the field to the contract later" | Frontend is already coding against the old one. Contract first. |
| "Auth middleware covers it" | Middleware proves *who*. Object-level authorization proves *may they touch this row*. A01 is the #1 risk. |
| "It's an internal endpoint, no validation needed" | Internal endpoints get exposed. Validate everything at the edge. |
| "Mock the DB, it's faster" | Mocked SQL proves nothing. Integration-test queries against a real engine. |
| "We'll add logging when something breaks" | Then you debug blind. Instrument in the same PR. |
| "Let's add Redis / Kafka / a microservice" | Prove the need with a number from the PRD first ([architecture.md](architecture.md)). |
| "The migration is small" | Small migrations take big locks. Check ([data.md](data.md)). |

## Outputs

- Code + tests + migrations in the repo.
- Contract updates in `docs/superskill/contracts/` (before code).
- ADRs for non-obvious choices: `docs/superskill/adr/` via `node <skill-dir>/scripts/new.mjs adr "<title>"` ([template](../../templates/adr.md)).
- Report to the PM per [orchestration.md](../pm/orchestration.md).

Related: [planning.md](../pm/planning.md), [code-review.md](../engineering/code-review.md), [frontend.md](../frontend/frontend.md)
