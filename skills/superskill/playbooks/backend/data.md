# Data

## Purpose / When to use

Model, change and protect the system's data. Use it for any schema design, migration, new query/list endpoint, tenancy decision, data retention or privacy question, and before Gate C for anything touching stored data. Examples use PostgreSQL; the principles apply to any relational store.

```
IRON LAW: EVERY SCHEMA CHANGE MUST BE SAFE TO DEPLOY WHILE THE OLD CODE IS STILL RUNNING,
AND EVERY DATABASE MUST HAVE A RESTORE YOU HAVE ACTUALLY TESTED.
```

## Process

1. **Model** from the PRD's nouns and invariants (what must always be true), not from the screens.
2. **Write the migration** in the project's tool (Prisma/Drizzle/Knex, Alembic, Flyway/Liquibase, golang-migrate, Ecto, sqlx...). Migrations live in the repo, run in CI on a fresh DB, and are never edited after merge.
3. **Classify the change**: additive (safe), or breaking for the running code -> expand/contract.
4. **Index for the queries** the endpoints actually run; check plans with `EXPLAIN (ANALYZE, BUFFERS)` on realistic data.
5. **Decide transactions and isolation** for each multi-write operation.
6. **Check privacy**: PII inventory, retention, deletion/export path, access controls.
7. **Verify**: migration up on a fresh DB and on a copy of production-like data; tests green; rollback or forward-fix plan written.

## Modeling

- Name things in the domain's language; singular or plural table names - follow the project.
- Primary keys: surrogate IDs (bigint identity internally, or UUIDv7/ULID - time-ordered, index-friendly); expose opaque IDs publicly.
- Constraints are free correctness: `NOT NULL` by default, `UNIQUE`, `CHECK`, foreign keys with deliberate `ON DELETE` behavior. Put invariants in the DB where it can enforce them.
- `created_at`, `updated_at` as `timestamptz` (UTC). Money as integer minor units or `numeric`, never float. Enums as lookup tables or text + check constraint (easier to extend than native enums in some DBs).
- JSONB for genuinely variable attributes, not to avoid modeling; index the keys you query.
- Normalize first (3NF); denormalize later with a measured reason and a plan to keep copies consistent.

## Migrations - expand/contract

Old and new application versions run side by side during deploys. Every change must work with both.

| Change | Safe sequence |
|---|---|
| Add column | Add nullable (or with a constant default) -> deploy code that writes it -> backfill in batches -> add `NOT NULL` (validate a `CHECK` first on big tables) |
| Rename column | Add new -> dual-write -> backfill -> switch reads -> stop writing old -> drop old (separate deploys) |
| Change type | Same as rename (new column) |
| Drop column | Stop reading/writing in code -> deploy -> drop in a later migration |
| Add index (Postgres, large table) | `CREATE INDEX CONCURRENTLY` (outside a transaction) |
| Add foreign key / check on large table | Add `NOT VALID`, then `VALIDATE CONSTRAINT` separately |

Also: set `lock_timeout` (and `statement_timeout`) for migrations so a blocked DDL fails fast instead of queueing all traffic behind it; backfill in small batches with pauses; never run long data migrations inside the deploy step. Prefer forward fixes over down-migrations for anything that touched data; take a backup or snapshot before destructive steps.

```sql
SET lock_timeout = '5s';
ALTER TABLE projects ADD COLUMN archived_at timestamptz;          -- expand
CREATE INDEX CONCURRENTLY idx_projects_active ON projects (tenant_id, created_at DESC) WHERE archived_at IS NULL;
-- later release, after code no longer reads projects.is_archived:
ALTER TABLE projects DROP COLUMN is_archived;                     -- contract
```

## Indexes

- Index for real query shapes: equality columns first, then range/sort columns (`(tenant_id, status, created_at)`). Match cursor pagination order.
- Partial indexes for hot subsets (`WHERE deleted_at IS NULL`); covering (`INCLUDE`) for index-only scans when measured.
- Every foreign key used in joins or cascades gets an index.
- Each index costs writes and storage - remove unused ones (check usage stats).
- Watch for N+1 queries in ORMs; batch or join. Turn on slow-query logging (e.g. `pg_stat_statements`).

## Transactions and isolation

- Wrap each business operation that writes more than one row/table in one transaction; keep it short; no network calls inside.
- Know your default: PostgreSQL is `READ COMMITTED`. Lost updates and write skew are possible at that level.
- Prevent races with: atomic updates (`UPDATE ... SET qty = qty - 1 WHERE qty > 0`), unique constraints, `SELECT ... FOR UPDATE` for read-modify-write, optimistic concurrency (version column / ETag), or `SERIALIZABLE` with retry on serialization failure.
- Uniqueness checks in code ("check then insert") race. Use a unique constraint and handle the conflict (`ON CONFLICT`).
- Events/messages to publish -> outbox in the same transaction (`playbooks/backend/architecture.md`).

## Soft delete, retention, audit

- Soft delete (`deleted_at`) only when the product needs restore/undo or audit; it complicates every query, unique constraint and index (use partial uniques `WHERE deleted_at IS NULL`).
- Legal/privacy deletion must be real: hard delete or irreversible anonymization, including in derived stores (search, cache, analytics, backups per retention policy).
- Audit trail for sensitive changes: append-only audit table or event log with actor, action, target, timestamp, request ID.
- Define retention per table in the RFC; schedule purges.

## Multi-tenancy

| Model | Isolation | Cost / complexity | Use when |
|---|---|---|---|
| Shared tables + `tenant_id` | Logical | Lowest | Default for SaaS |
| Schema per tenant | Stronger | Migrations x N | Few large tenants, per-tenant customization |
| Database per tenant | Strongest | Highest ops | Regulatory isolation, data residency, very large tenants |

With shared tables: `tenant_id` on every tenant-owned row and as the leading column of indexes; enforce in one place (repository layer or query scope) and add defense in depth with PostgreSQL Row-Level Security (`CREATE POLICY ... USING (tenant_id = current_setting('app.tenant_id')::uuid)`). Test cross-tenant access explicitly - it is the most damaging bug class in SaaS. Cache keys include the tenant.

## Backups and recovery

- Managed database with automated backups and **point-in-time recovery (PITR)**; retention matched to business needs.
- Define **RPO** (max data loss) and **RTO** (max downtime) in the PRD/RFC; choose backups/replicas to meet them.
- Copies in another region/account for disaster recovery; encrypted.
- **Restore drill**: actually restore to a fresh instance on a schedule and time it. An untested backup is a hope.
- Seed and fixture data for dev/test is synthetic - never copy production PII to lower environments without masking.

## PII and sensitive data

- Inventory: which columns hold personal data, why, legal basis, retention. Minimize - don't store what you don't need.
- Encryption in transit (TLS) and at rest (provider); field-level encryption or tokenization for high-risk data (government IDs, health, payment data - prefer a PCI-compliant processor so card data never touches you).
- Passwords only as slow salted hashes (Argon2id, scrypt, bcrypt) - see `security.md`.
- Support data subject requests (export, delete) if GDPR/CCPA-style rules apply; involve the user for legal decisions.
- Keep PII out of logs, URLs, analytics events and error trackers.

## Checklist

- [ ] Constraints (NOT NULL, FK, UNIQUE, CHECK) express the invariants
- [ ] Migration is expand/contract-safe, has `lock_timeout`, concurrent index builds, batched backfills
- [ ] Migration ran on a fresh DB in CI; plan exists for rollback/forward-fix
- [ ] Queries have matching indexes; `EXPLAIN` checked for new list/search endpoints
- [ ] Multi-write operations in transactions; races handled by constraints/locks/versions
- [ ] Tenant scoping enforced and tested; RLS considered
- [ ] PII inventoried; retention and deletion path defined; nothing sensitive logged
- [ ] Backups + PITR on; last restore drill date known

## Red flags

| Thought | Reality |
|---|---|
| "Rename the column in one migration" | The running version breaks mid-deploy. Expand/contract over releases. |
| "Add the index, it's quick" | On a big table without `CONCURRENTLY` it blocks writes. |
| "Check if it exists, then insert" | Race. Unique constraint + `ON CONFLICT`. |
| "We'll validate in the app, no need for DB constraints" | Every other code path, script and future bug skips your app check. |
| "Soft delete everything, just in case" | Every query now has a trap, and GDPR deletion isn't satisfied. |
| "Backups are on, so we're safe" | Not until you've restored one and timed it. |
| "Copy prod to staging to debug" | That's a PII leak. Mask or synthesize. |
| "Filter by tenant in the controller" | One forgotten filter = cross-tenant breach. Enforce centrally + RLS. |

## Outputs

- Migrations + model code; data section of the RFC (model, indexes, tenancy, retention, RPO/RTO); ADR for tenancy model and major data decisions

## Related

- `playbooks/backend/architecture.md` (outbox, caching), `playbooks/backend/api-design.md` (pagination, ETags), `playbooks/backend/security.md`, `playbooks/backend/operations.md` (backups, restore drills)
- `templates/rfc.md`, `templates/adr.md`
