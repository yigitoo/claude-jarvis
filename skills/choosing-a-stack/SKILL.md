---
name: choosing-a-stack
description: Use when starting a new project or service, when someone asks "what should I build this with?", "which language/framework/database/host?", "should we use Mongo/Kubernetes/Rust/serverless?", when a PRD requirement seems to exceed the current stack, or when a second language, database or infrastructure component is being proposed - gives defaults, decision matrices and the ADR discipline for stack choices.
---

# Choosing a Stack

## Overview

Pick the most boring technology that meets the written requirements, and record why in an ADR.

**Core principle:** team skill and operational familiarity beat benchmark wins. Your bottleneck is almost always the database, the network and your own understanding - not the language.

## When to Use

- New project, new service, new deployable, or a prototype that is about to become a product
- "Which language / framework / database / host / queue should we use?"
- Someone proposes adding a second language, a second database, Kubernetes, a message broker, a search engine or a vector database
- A PRD requirement (latency, real-time, residency, offline, ML) looks impossible on the current stack
- Design phase (phase 3) when no stack exists yet

**When NOT to use:**
- The project already has a stack and the work fits it. **Use the existing stack.** Detect it with `node ../superskill/scripts/detect-stack.mjs` and follow its conventions.
- Choosing a library inside an established stack (that is a normal dependency decision - see `security-hardening` for dependency vetting).
- Throwaway spikes explicitly labelled as such (see `rapid-prototyping`) - but the moment it ships, come back here.

## The Iron Law

```
CHOOSE BORING TECHNOLOGY UNLESS A WRITTEN REQUIREMENT FORCES OTHERWISE.
Every deviation from the defaults names the requirement it serves, in an ADR.
```

Every "innovation token" spent on the stack is one not spent on the product. A small team has roughly three to spend over the life of a product. Spend them on what differentiates the product.

## Process

Create a todo for each step.

1. **Detect what exists.** Run `node ../superskill/scripts/detect-stack.mjs`. Read the repo, the deploy config and any existing ADRs in `docs/superskill/adr/`. If a stack exists and the work fits, stop here and use it.
2. **Collect constraints** from the PRD (`docs/superskill/prd/`) and the user. Fill this table - no blanks; "unknown" is allowed but must become a question to the PM:

   | Constraint | Value |
   |---|---|
   | Team/user skills (languages actually shipped before) | |
   | Existing code, infra, cloud account, contracts | |
   | Peak load (requests/s read and write), data volume and growth | |
   | Latency targets (p95/p99) for critical paths | |
   | Real-time needs (presence, collaboration, streaming) | |
   | Offline / local-first / mobile needs | |
   | Compliance and data residency (GDPR, HIPAA, PCI, region) | |
   | AI/ML needs (model hosting, embeddings, Python-only libraries) | |
   | Budget (infra per month, people) | |
   | Deadline for first release | |
   | Who operates it at 3 a.m. | |

3. **Start from the defaults** (table below). Deviate only for a constraint you can point at in the table.
4. **Score at most 2-3 candidates** on the decision matrix. Weights come from the constraints and sum to 100.
5. **Spike the riskiest requirement** if the matrix is close or a requirement is unproven: time-boxed (hours, not days), a throwaway branch, one measurable question ("can Postgres + pgvector return top-10 over 2M chunks under 100 ms p95 on the planned instance?").
6. **Write the ADR** with `node ../superskill/scripts/new.mjs adr "Stack: <choice>"` (template `../superskill/templates/adr.md`): context (the constraint table), options, scores, decision, consequences, and the **revisit condition** ("revisit if write QPS > 2k sustained or a second team needs independent deploys").
7. **Pin versions** after checking each project's current LTS/stable release on its official site. Never pin from memory.

## Defaults

| Need | Default | Why |
|---|---|---|
| Web app / API with a TS frontend | TypeScript on Node.js LTS (Bun/Deno only if the team already uses them) | One language across FE/BE, shared schemas, generated types |
| Database | PostgreSQL (managed, with PITR) | Integrity, JSONB, full-text, pgvector, every host supports it |
| Cache / rate limit / ephemeral data | Redis or Valkey | Simple, fast, understood |
| Background jobs | DB-backed queue (pg-boss, Graphile Worker, Oban, Solid Queue, river) | One less system; jobs commit with the data |
| Hosting | Managed PaaS or serverless containers | No cluster to operate |
| Auth | Proven library or managed identity provider (OIDC) | Auth is easy to get subtly wrong |
| Files | Object storage + signed URLs | Stateless app, cheap, CDN-able |
| Email/SMS/payments | Managed providers | Deliverability and PCI are not your product |

## Language matrix

| Language | Strengths | Weak spots | Pick when |
|---|---|---|---|
| **TypeScript / Node** | Huge ecosystem, shared types with FE, fast iteration, strong OpenAPI tooling | CPU-bound work, runtime type gaps without validation | Most web products; small full-stack teams |
| **Go** | Simple, fast, low memory, static binary, strong concurrency | More boilerplate, smaller web-framework ecosystem | Network services, infra tools, high concurrency on a small ops budget |
| **Python** | Data/ML ecosystem, FastAPI/Django, fast prototyping | Raw throughput, packaging complexity | AI/ML-heavy features, data pipelines, admin-heavy apps |
| **Rust** | Performance, memory safety, predictable latency | Learning curve, slower iteration | Hot paths with hard CPU/latency budgets, systems components |
| **Java / Kotlin** | Mature JVM, Spring/Ktor, tooling, libraries | Heavier runtime and ceremony | Enterprise integration, JVM teams, large long-lived codebases |
| **Elixir** | BEAM concurrency, fault tolerance, Phoenix LiveView | Smaller hiring pool and ecosystem | Real-time, chat, presence, many long-lived connections |
| **C# / .NET** | Fast runtime, ASP.NET Core, strong tooling | Ecosystem tied to Microsoft shops | Teams and customers already on .NET/Azure |

## Database matrix

| Database | Use for | Avoid when |
|---|---|---|
| **PostgreSQL** | Almost everything transactional; JSONB for variable fields; pgvector for embeddings; full-text for basic search | You truly need multi-region active-active writes (consider managed distributed SQL) |
| **SQLite** | Embedded, single-node, local-first, tests, edge with replication (Litestream, libSQL/Turso) | Many concurrent writers across machines |
| **MySQL / MariaDB** | Team or host already standardized on it; large read-heavy OLTP | You need Postgres-specific types/extensions |
| **MongoDB** | Document-shaped data with few cross-document invariants; experienced team | Relational data with joins and transactions at the core |
| **Redis / Valkey** | Cache, sessions, rate limits, locks, leaderboards, short-lived queues | Primary store of record |
| Specialists | Search (OpenSearch, Meilisearch, Typesense), analytics (ClickHouse, DuckDB), time series | Before Postgres has demonstrably hit its limit for that workload |

## Hosting matrix

| Option | Good for | Watch out for |
|---|---|---|
| PaaS (Render, Fly.io, Railway, Heroku-style) | Small teams, monolith + Postgres, fast start | Cost at scale, region/feature limits |
| Serverless functions (Vercel, Netlify, Cloudflare Workers, AWS Lambda) | Spiky traffic, FE-coupled APIs, edge logic | Cold starts, execution limits, DB connection storms (use a pooler/HTTP driver) |
| Serverless containers (Cloud Run, App Runner, Azure Container Apps) | Containers without cluster ops | Request timeouts, min-instance cost |
| Managed Kubernetes | Many services, a platform team, special networking | Operational load; rarely right for an MVP |
| VPS / bare metal | Predictable cost, full control | You own patching, backups, failover |

Prefer the user's existing cloud account and the region closest to their users and residency rules. Managed Postgres with point-in-time recovery is worth paying for.

## Decision matrix

Score 1-5, multiply by weight. Weights are derived from the constraint table and sum to 100. The defaults below fit a typical small product team.

| Criterion | Weight | Option A | Option B |
|---|---|---|---|
| Team skill / familiarity | 30 | | |
| Fit to latency/throughput/real-time needs | 15 | | |
| Ecosystem (libraries, OpenAPI tooling, SDKs we need) | 15 | | |
| Operability (deploy, observe, hire, debug at 3 a.m.) | 15 | | |
| Cost (infra + people) | 10 | | |
| Time to first release | 15 | | |

If the top two are within about 10%, pick the one the team already knows.

## Worked example

**Situation:** two developers who ship TypeScript daily; B2B invoicing SaaS; 300 tenants in year one; PRD says p95 < 300 ms for list pages, EU data residency, PDF generation, launch in 10 weeks.

<Bad>
"Go microservices on Kubernetes with MongoDB and Kafka, so we are ready to scale."
- Team has never shipped Go: -30 weight on familiarity.
- Kubernetes + Kafka for ~5 QPS: weeks of ops work, zero product value.
- Invoices are relational (customers, lines, payments, taxes) with invariants: Mongo pushes integrity into app code.
</Bad>

<Good>
"TypeScript modular monolith (Fastify + Zod + Drizzle), PostgreSQL managed in an EU region with PITR, pg-boss for PDF jobs, object storage for PDFs, deployed to a managed container platform in the EU."

| Criterion | W | TS monolith | Go services |
|---|---|---|---|
| Team skill | 30 | 5 -> 150 | 2 -> 60 |
| Fit to needs | 15 | 4 -> 60 | 5 -> 75 |
| Ecosystem | 15 | 5 -> 75 | 4 -> 60 |
| Operability | 15 | 4 -> 60 | 2 -> 30 |
| Cost | 10 | 4 -> 40 | 3 -> 30 |
| Time to release | 15 | 5 -> 75 | 2 -> 30 |
| **Total** | 100 | **460** | **285** |

ADR revisit condition: "Revisit job infrastructure if PDF backlog age exceeds 5 minutes at p95 for a week; revisit services only if a second team needs independent deploys."
</Good>

## Reference stacks (examples, not mandates)

```
TypeScript: Node.js LTS | Fastify / Hono / NestJS | Zod (shared with FE)
            PostgreSQL + Drizzle or Prisma, migrations in repo | pg-boss or BullMQ
            OpenAPI in repo -> generated types/clients | Vitest + Testcontainers
            OpenTelemetry SDK -> OTLP | managed containers + managed Postgres
Python:     FastAPI + Pydantic | SQLAlchemy 2 + Alembic | Celery/RQ or a Postgres queue
            pytest + Testcontainers | uv for packaging
Go:         net/http (or chi/echo) | sqlc or pgx | golang-migrate | river (Postgres jobs)
            go test + Testcontainers | single static binary in a distroless image
```

Check current major versions and LTS status on each project's site before pinning them.

## Common Rationalizations

| Excuse | Reality |
|---|---|
| "X benchmarks 10x faster" | Your p95 is dominated by queries and network hops. Profile before choosing a language for speed. |
| "Everyone is talking about the new framework" | That is an innovation token. Spend it only with a written requirement. |
| "Mongo because we don't know the schema yet" | You know the nouns. Write them down; JSONB covers the truly variable parts. |
| "Kubernetes so we're ready to scale" | You will spend the scale budget operating Kubernetes. PaaS until it hurts, measurably. |
| "A separate database per feature keeps things clean" | Joins and transactions across them become your problem. One DB, separate schemas per module. |
| "Rewrite it in Rust/Go" | Profile first, optimize the hot path, rewrite only with numbers in an ADR. |
| "No ADR needed, it's obvious" | Obvious today, mysterious in six months. The ADR is 15 lines. |
| "The user mentioned they like Elixir" | Preference is input to the matrix, not the decision. Ask who will operate it. |

## Red Flags - STOP

- Choosing before the constraint table is filled
- A candidate nobody on the team has shipped to production, without a spike
- More than one new technology in the same decision
- "Future scale" as the only argument
- A new datastore when Postgres has not been shown to fail at the workload
- No revisit condition in the ADR

**All of these mean: go back to step 2, fill the constraints, score again.**

## Quick Reference

| Question | Default answer |
|---|---|
| Language for a web product | The one the team ships today; else TypeScript |
| Database | PostgreSQL |
| Jobs | Postgres-backed queue |
| Services or monolith | Modular monolith (see `backend-architecture`) |
| Hosting | Managed PaaS / serverless containers in the users' region |
| When to deviate | A named constraint the default demonstrably cannot meet |
| Output | ADR with matrix and revisit condition |

## Integration

- **Before:** `writing-prds` (constraints and numbers), `product-discovery` (is this worth building at all)
- **After:** `backend-architecture` (shape the system), `data-modeling` (model in the chosen database), `operations-sre` (pipeline and hosting setup), `scalability` (if the PRD has hard numbers)
- **Related:** `rapid-prototyping` (spikes), `building-ai-features` (model hosting and Python-only libraries), `frontend-architecture` (FE stack must share contracts)
- **Shared assets:** `../superskill/templates/adr.md`, `../superskill/scripts/detect-stack.mjs`, `../superskill/scripts/new.mjs`
- **Outputs:** ADR in `docs/superskill/adr/` with the filled constraint table, decision matrix and revisit condition

Rationalization-table and red-flag format adapted from obra/superpowers test-driven-development (MIT).
