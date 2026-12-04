# Backend engineering

## Purpose / When to use

Entry point for the Backend role: domain, data, APIs, auth, security and operations. Use it for every backend work order, for any "API / database / auth / server / jobs / infra / performance" request, and when the PM needs a backend opinion during Design (Gate B). It routes to the specific backend playbooks and holds the per-work-order checklist.

Backend here is **stack-agnostic**: principles and decision matrices first, examples lean TypeScript but apply to Go, Python, Rust, Java/Kotlin or Elixir. The project's existing stack and the user's CLAUDE.md always win.

```
IRON LAW: THE CONTRACT IS THE PRODUCT BOUNDARY.
Design and freeze the API contract before implementation; implement to it; test against it.
Changing a frozen contract is a PM decision, not an implementation detail.
```

## Routing

| Situation | Open |
|---|---|
| New project, or "which language / database / host?" | `playbooks/backend/stack-selection.md` |
| System shape, modules, services, queues, caching, ADRs | `playbooks/backend/architecture.md` |
| Endpoints, contract, errors, pagination, webhooks, mocks for FE | `playbooks/backend/api-design.md` |
| Schema, migrations, indexes, transactions, tenancy, backups, PII | `playbooks/backend/data.md` |
| Auth, permissions, secrets, dependencies, OWASP, AI features | `playbooks/backend/security.md` |
| Logs, traces, SLOs, CI/CD, deploys, flags, incidents | `playbooks/backend/operations.md` |
| A bug or failing test | `playbooks/engineering/debugging.md` first, then the area above |

Most M/L features touch api-design + data + security; open all three.

## Where backend sits in the pipeline

| Phase | Backend does | Artifact |
|---|---|---|
| 1 Discover | Flags technical constraints, integrations, data sensitivity, rough cost | Notes to the PM |
| 3 Design | Proposes architecture and data model; writes the contract; ADRs for significant choices | `docs/superskill/rfc/`, `adr/`, `contracts/<slug>.openapi.yaml` |
| Gate B | Contract freeze: examples on every operation, errors defined, mock server runs | Frozen contract the FE builds against |
| 5 Build | Implements work orders (TDD), migrations, runbooks | Code, tests, report |
| 6 Verify | Contract tests, security checklist, load check if the PRD has numbers | Evidence in the report |
| 7 Launch | Deploy strategy, dashboards and alerts live, rollback plan rehearsed | Release checklist items |

## Process (per work order)

1. **Read** the work order, its PRD section, the contract and relevant ADRs. Run `node <skill-dir>/scripts/detect-stack.mjs` and read the existing code: framework, ORM/query layer, migration tool, test runner, error and logging conventions. Follow them.
2. **Clarify** anything the work order or contract leaves open (status codes, limits, permissions, data retention) - ask the PM before coding (NEEDS_CONTEXT), don't guess.
3. **Design the change**: data changes (expand/contract if live), authz rule per operation, failure modes (timeouts, retries, duplicates, partial failure), observability (what log/metric/span proves it works).
4. **Test first** (`playbooks/engineering/tdd.md`): domain unit tests, integration tests against a real database (containers, not mocks of your own DB), contract tests that validate responses against the OpenAPI document.
5. **Implement** in small commits (`playbooks/engineering/git-workflow.md`). Keep handlers thin: parse/validate -> authorize -> domain logic -> persist -> respond.
6. **Verify** with real commands (`playbooks/engineering/verification.md`): tests, typecheck/lint, migration up (and down or forward-fix plan) on a fresh DB, contract validation, security checks. Paste output.
7. **Report** with one status (DONE / DONE_WITH_CONCERNS / BLOCKED / NEEDS_CONTEXT) via `templates/report.md`, including contract deviations found and follow-ups.

## Per-work-order checklist

**Contract**
- [ ] Every operation implemented matches the frozen contract (paths, params, bodies, status codes, headers)
- [ ] Errors use RFC 9457 problem details with stable `type` URIs
- [ ] Contract tests pass; no undocumented fields in responses

**Correctness and data**
- [ ] Input validated at the boundary (schema), business rules in the domain layer
- [ ] Migrations are backward compatible with the running version (expand/contract); tested on a copy of realistic data size if tables are large
- [ ] Transactions cover multi-write invariants; no external calls inside DB transactions; outbox for "write + publish"
- [ ] Mutations that can be retried are idempotent (idempotency key or natural key)
- [ ] Queries for new list/filter endpoints have supporting indexes; pagination bounded

**Security**
- [ ] Authn required unless explicitly public; authz checked per object (no IDOR), deny by default
- [ ] No secrets in code, logs, errors or the client; new secrets in the secret manager
- [ ] New dependencies justified, pinned via lockfile, scanned
- [ ] Rate limits on auth, expensive and public endpoints
- [ ] For LLM features: prompt-injection and output-handling controls (`security.md`)

**Operations**
- [ ] Structured logs with request/trace ID; no PII or tokens logged
- [ ] Metrics/spans for the new path; SLO impact considered; alerts if user-facing and critical
- [ ] Config via environment; feature flag for risky behavior; rollback path known
- [ ] Runbook entry for new failure modes (jobs, integrations, queues)

## Defaults (when the project has none)

- Boring, proven technology; one deployable (modular monolith); PostgreSQL; managed hosting.
- OpenAPI contract in the repo, generated server types or validators, generated client for the FE.
- 12-factor configuration; health and readiness endpoints; graceful shutdown.
- UTC everywhere, ISO 8601 on the wire, money as integer minor units or decimal - never float.
- IDs: opaque, non-sequential in public URLs (UUIDv7 or ULID sort well in indexes).

## Red flags

| Thought | Reality |
|---|---|
| "I'll tweak the response shape, FE can adapt" | The contract is frozen. Propose a change to the PM; version it if needed. |
| "Auth can come later" | Retrofitted authz misses objects. Decide the rule per operation now. |
| "Mock the database in tests, it's faster" | You will ship SQL that never ran. Integration tests use a real DB. |
| "Just add a column and deploy" | On a live table that may lock or break the old version. Expand/contract. |
| "We'll add logging when something breaks" | Then you debug blind. Instrument the path as you build it. |
| "Microservices from day one" | Distributed monolith. Modules first (`architecture.md`). |
| "This endpoint is internal, no rate limit" | Internal endpoints get exposed and abused. Limit and authenticate. |
| "It works locally" | Evidence is CI + contract tests + a migration on a fresh DB. |

## Outputs

- Contract (`docs/superskill/contracts/`), RFC/ADRs (`docs/superskill/rfc/`, `adr/`) during Design
- Code, migrations, tests, runbook entries during Build
- Report (`templates/report.md`) per work order

## Related

- `playbooks/backend/stack-selection.md`, `architecture.md`, `api-design.md`, `data.md`, `security.md`, `operations.md`
- `playbooks/frontend/frontend.md` - how the FE consumes the contract and mocks it
- `playbooks/engineering/tdd.md`, `debugging.md`, `verification.md`, `code-review.md`
- `templates/api-contract.openapi.yaml`, `templates/adr.md`, `templates/rfc.md`, `templates/work-order.md`, `templates/report.md`
- `prompts/backend-implementer.md`
