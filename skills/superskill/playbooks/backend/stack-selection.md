# Stack selection

## Purpose / When to use

Choose language, framework, database and hosting for a new project or a new service. Use it in Design (phase 3) when no stack exists, when the PRD has requirements the current stack cannot meet, or when the user asks "what should I build this with?". Record the outcome as an ADR (`templates/adr.md`).

If the project already has a stack, **use it**. Adding a second language or database is an architecture decision that needs a written reason, not a preference.

```
IRON LAW: CHOOSE BORING TECHNOLOGY UNLESS A WRITTEN REQUIREMENT FORCES OTHERWISE.
Team skill and operational familiarity beat benchmark wins.
Every "innovation token" spent on the stack is one not spent on the product.
```

## Process

1. **Collect constraints** from the PRD and the user: team/user skills, existing code and infra, expected load (requests/s, data volume), latency targets, real-time needs, compliance/data residency, budget, deadline, who operates it at 3 a.m.
2. **Default first** (table below). Only deviate for a constraint you can name.
3. **Score at most 2-3 candidates** on the decision matrix; weights come from the constraints.
4. **Spike if unsure**: a time-boxed proof (hours, not days) on the riskiest requirement.
5. **Write the ADR**: context, options, decision, consequences, and the condition that would make you revisit.

## Defaults

| Need | Default | Why |
|---|---|---|
| Web app / API, TS frontend | TypeScript on Node.js (or Bun/Deno if the team uses them) | One language across FE/BE, shared schemas and generated types |
| Database | PostgreSQL | Relational integrity, JSONB, full-text, extensions, every host supports it |
| Cache / rate limit / ephemeral queue | Redis (or Valkey) | Simple, fast, well understood |
| Background jobs | DB-backed queue first (e.g. pg-boss, Oban, Sidekiq-style on Postgres), broker later | One less system to run |
| Hosting | Managed PaaS or serverless containers | No cluster to operate until scale demands it |
| Auth | Proven library or managed provider | Auth is easy to get subtly wrong |

## Language matrix

| Language | Strengths | Weak spots | Pick when |
|---|---|---|---|
| **TypeScript / Node** | Huge ecosystem, shared types with FE, fast iteration, great OpenAPI tooling | CPU-bound work, runtime type gaps without validation | Most web products; small full-stack teams |
| **Go** | Simple, fast, low memory, single static binary, strong concurrency | More boilerplate, smaller web-framework ecosystem | Network services, infra tooling, high concurrency with a small ops budget |
| **Python** | Data/ML ecosystem, fast prototyping, FastAPI/Django | Raw throughput, packaging complexity | AI/ML-heavy features, data pipelines, Django-style admin apps |
| **Rust** | Performance, memory safety, predictable latency | Learning curve, slower iteration | Hot paths with hard latency/CPU budgets, systems components |
| **Java / Kotlin** | Mature JVM, Spring/Ktor, strong tooling and libraries | Heavier runtime and ceremony | Enterprise integrations, teams already on JVM, large long-lived codebases |
| **Elixir** | BEAM concurrency, fault tolerance, Phoenix LiveView, real-time | Smaller hiring pool and ecosystem | Real-time/chat/presence, many long-lived connections |

## Database matrix

| Database | Use for | Avoid when |
|---|---|---|
| **PostgreSQL** | Default for almost everything transactional; JSONB for flexible fields; pgvector for embeddings | You truly need multi-region active-active writes (consider managed distributed SQL) |
| **SQLite** | Embedded, single-node apps, local-first, tests, edge with replication tools (e.g. Litestream, libSQL/Turso) | Many concurrent writers across machines |
| **MySQL / MariaDB** | Teams and hosts already standardized on it; large read-heavy OLTP | You need Postgres-specific features (rich types, extensions) |
| **MongoDB** | Document-shaped data with few cross-document invariants; teams experienced with it | Relational data with joins and transactions at the core |
| **Redis / Valkey** | Cache, sessions, rate limits, locks, leaderboards, short-lived queues | Primary store of record |
| Specialists | Search (OpenSearch/Meilisearch/Typesense), analytics (ClickHouse, DuckDB), time series | Before Postgres has demonstrably hit its limit for that workload |

## Hosting matrix

| Option | Good for | Watch out for |
|---|---|---|
| PaaS (Render, Fly.io, Railway, Heroku-style) | Small teams, monolith + Postgres, fast start | Cost at scale, region/feature limits |
| Serverless functions (Vercel, Netlify, Cloudflare Workers, AWS Lambda) | Spiky traffic, FE-coupled APIs, edge logic | Cold starts, execution limits, DB connection pooling |
| Serverless containers (Cloud Run, App Runner, Azure Container Apps) | Containers without cluster ops | Request timeouts, min instances cost |
| Kubernetes (managed) | Many services, platform team, special networking | Operational load; rarely right for an MVP |
| VPS / bare metal | Predictable cost, full control | You own patching, backups, failover |

Prefer the user's existing cloud account and the region closest to their users and data-residency rules. Managed Postgres with point-in-time recovery is worth paying for.

## Decision matrix (fill per decision)

Score 1-5, multiply by weight (weights from constraints; they sum to 100).

| Criterion | Weight | Option A | Option B |
|---|---|---|---|
| Team skill / familiarity | 30 | | |
| Fit to latency/throughput needs | 15 | | |
| Ecosystem (libraries, OpenAPI tooling, SDKs we need) | 15 | | |
| Operability (deploy, observe, hire, debug at 3 a.m.) | 15 | | |
| Cost (infra + people) | 10 | | |
| Time to first release | 15 | | |

If the top two are within ~10%, pick the one the team already knows.

## TS-leaning reference stack (example, not mandate)

```
Runtime: Node.js LTS  |  HTTP: Fastify / Hono / NestJS  |  Validation: Zod (shared with FE)
DB: PostgreSQL + Drizzle or Prisma + migrations in repo  |  Jobs: pg-boss or BullMQ (Redis)
Contract: OpenAPI in repo -> generated types/clients  |  Tests: Vitest + Testcontainers
Observability: OpenTelemetry SDK -> OTLP  |  Hosting: managed container platform + managed Postgres
```

Check current major versions and LTS status on each project's site before pinning them.

## Red flags

| Thought | Reality |
|---|---|
| "X benchmarks 10x faster" | Your bottleneck is the database and the network, not the language. |
| "Let's use the new framework everyone is talking about" | That is an innovation token. Spend it only with a written reason. |
| "Mongo because we don't know the schema yet" | You do know it; write it down. Postgres JSONB covers the truly flexible parts. |
| "Kubernetes so we're ready to scale" | You will spend the scale budget operating Kubernetes. PaaS until it hurts. |
| "Separate database per feature" | Joins and transactions across them become your problem. One DB, separate schemas. |
| "Rewrite it in Rust/Go" | Profile first; optimize the hot path; rewrite only with numbers. |
| "No ADR needed, it's obvious" | Obvious today, mysterious in six months. Write the 15-line ADR. |

## Outputs

- ADR in `docs/superskill/adr/` (stack choice, with the revisit condition)
- Filled decision matrix in the ADR or RFC

## Related

- `playbooks/backend/architecture.md` - shape of the system once the stack is chosen
- `playbooks/backend/data.md` - modeling once the database is chosen
- `playbooks/backend/operations.md` - hosting, CI/CD, environments
- `templates/adr.md`, `scripts/detect-stack.mjs`
