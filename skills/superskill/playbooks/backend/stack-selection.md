# Stack selection

**Purpose:** choose a backend language, framework, database and hosting that the team can ship and operate - not the most interesting option. Output is one ADR.

**When to use:** greenfield projects, a new service, or when the user asks "what should we use?". **Skip** when a stack already exists: the existing stack wins unless it provably cannot meet a PRD requirement. Rewrites need an ADR and user approval at Gate A.

## The Iron Law

```
CHOOSE BORING TECHNOLOGY UNLESS A WRITTEN REQUIREMENT FORCES OTHERWISE.
```

Every unfamiliar technology spends an "innovation token" (Dan McKinley, "Choose Boring Technology"). A small team has very few. Spend them on what makes the product different, not on plumbing.

## Process

1. **Collect constraints** from the PRD and the user (ask only what you cannot find):
   - Who will maintain this? Languages they already know well.
   - Latency/throughput targets with numbers (p95, requests/s), or "normal web app".
   - Workload shape: CRUD, realtime/websockets, CPU-heavy, ML/data, long-running jobs.
   - Ecosystem needs: specific SDKs (payments, ML, auth), compliance, on-prem.
   - Hosting constraints: budget, existing cloud account, region/data residency.
   - Frontend stack (sharing types and validation with a TS frontend is a real win).
2. **Score 2-3 candidates** with the matrix below. Weight "team knows it" highest.
3. **Pick, then write an ADR** (`node <skill-dir>/scripts/new.mjs adr "Backend stack"`, [template](../../templates/adr.md)): context, options, decision, consequences, what would make us revisit.
4. **Bring the choice to the user** only if it is costly to reverse and the constraints did not decide it; otherwise it is a PM ruling logged in the ADR.

## Language/runtime matrix

| Option | Strong at | Weak at | Pick when |
|---|---|---|---|
| **TypeScript / Node** (Node, Bun, Deno) | Shared types with a TS frontend, huge ecosystem, fast iteration, serverless/edge friendly | CPU-bound work, ecosystem churn, runtime type safety needs schemas | Default for web products with a React/Next frontend and a small team |
| **Go** | Simple concurrency, single static binary, low memory, fast startup, great for network services and CLIs | Less expressive domain modeling, fewer batteries for web apps | High-throughput APIs, infra/proxy services, teams that value simplicity |
| **Python** (FastAPI, Django) | Data/ML/AI ecosystem, Django's batteries (admin, ORM, auth), readable | Raw throughput, typing is optional, packaging friction | AI/ML-heavy products, data pipelines, admin-heavy CRUD (Django) |
| **Rust** | Performance, memory safety without GC, correctness | Slow to write, steep learning curve, smaller web ecosystem | Hot paths with hard latency/CPU limits, systems components, WASM |
| **Java / Kotlin** (Spring, Ktor, Quarkus) | Mature enterprise ecosystem, tooling, JVM performance, hiring | Heavier footprint and ceremony | Enterprise integrations, teams already on JVM, complex domains |
| **Elixir** (Phoenix) | Realtime (channels, LiveView), fault tolerance (OTP), massive concurrency | Smaller hiring pool and library ecosystem | Chat, collaboration, presence, many long-lived connections |
| **Ruby** (Rails) / **PHP** (Laravel) | Fastest CRUD-to-production, conventions, batteries | Throughput, typing | Small team, CRUD SaaS, the team already knows it |

Tie-breakers: (1) what the team knows, (2) shared language with the frontend, (3) the one SDK you cannot live without, (4) operational simplicity.

## Database matrix

| Option | Use for | Avoid when |
|---|---|---|
| **PostgreSQL** (default) | Almost everything: relational data, JSONB documents, full-text search, geospatial (PostGIS), queues (`SKIP LOCKED`), vectors (pgvector extension) | You truly need multi-region active-active writes with no ops team (consider a managed distributed SQL) |
| **SQLite** | Single-node apps, embedded, local-first, tests, low-ops small products (with replication tools such as Litestream) | Many concurrent writers across machines |
| **MySQL / MariaDB** | Team or host standardizes on it; proven at scale | You need Postgres-only features (rich types, extensions) |
| **MongoDB** | Truly document-shaped, schema-varying data with few cross-document joins | Relational data with integrity rules (most SaaS) |
| **Redis / Valkey** | Cache, rate-limit counters, ephemeral sessions, pub/sub, simple queues | Primary store of record |
| **Search engine** (OpenSearch, Meilisearch, Typesense) | Typo-tolerant faceted search over large catalogs | Postgres full-text is enough (start there) |
| **Analytics store** (ClickHouse, BigQuery, DuckDB) | Large event analytics | OLTP; start with product analytics tool or Postgres |

Rule: one primary database. Add a second store only when a measured requirement demands it, and record it in an ADR.

## ORM / data access

Pick what the stack's community treats as standard and that supports migrations as code: e.g. Drizzle or Prisma (TS), sqlc or GORM (Go), SQLAlchemy + Alembic or Django ORM (Python), sqlx or Diesel (Rust), JPA/Hibernate or jOOQ + Flyway (JVM), Ecto (Elixir). Requirements: typed results, raw SQL escape hatch, reviewable migration files.

## Hosting matrix

| Option | Good for | Watch out |
|---|---|---|
| **PaaS** (Render, Railway, Fly.io, Heroku, platform of the frontend host) | MVPs and small teams: git push deploys, managed Postgres, previews | Cost at scale, region limits, vendor features |
| **Serverless functions** (Vercel, Netlify, Cloudflare Workers, AWS Lambda) | Spiky traffic, frontend-coupled APIs, edge logic | Cold starts, execution limits, DB connection pooling, long jobs |
| **Containers on managed runtime** (Cloud Run, ECS/Fargate, Azure Container Apps) | Steady services, any language, scale to zero on some | More config than PaaS |
| **Kubernetes** | Many services, platform team exists | Operational cost; never the default for a new product |
| **VPS** (Hetzner, DigitalOcean) + Docker | Cheapest steady compute, full control | You own patching, backups, TLS, monitoring |

Default for a new product: PaaS or serverless next to the frontend host + a managed Postgres with point-in-time recovery. Verify current pricing and limits on the vendor's site before recommending; they change often.

## Checklist before writing the ADR

- [ ] Team skill matches the choice (or the learning cost is accepted in writing).
- [ ] Required SDKs exist and are maintained (check last release date and open issues).
- [ ] Managed database with automated backups and PITR is available in the chosen region.
- [ ] Local dev works with one command (`docker compose up` or equivalent).
- [ ] CI can run tests against a real database.
- [ ] Cost estimate at launch traffic and at 10x.
- [ ] Exit path: how hard is it to move hosts later? (Containers and Postgres keep it easy.)

## Red flags

| Thought | Reality |
|---|---|
| "Let's use X, I've wanted to try it" | That's spending an innovation token on yourself, not the product. |
| "We need it to scale to millions" | The PRD says 500 users. Design for 10x the PRD, not 10000x. |
| "Microservices from day one" | Distributed monolith with network failures. Start modular ([architecture.md](architecture.md)). |
| "NoSQL is more flexible" | Flexible schemas move validation into every reader. Postgres JSONB gives you both. |
| "Kubernetes so we're future-proof" | You bought a platform team you do not have. |
| "The frontend is TS but Go is faster" | Faster at what number? Shared types often beat raw speed for a small team. |

## Outputs

- `docs/superskill/adr/ADR-xxxx-backend-stack.md` with the scored matrix.
- Updated brief/PRD "Constraints" section if the choice adds any.

Related: [backend.md](backend.md), [architecture.md](architecture.md), [data.md](data.md), [operations.md](operations.md)
