# Data

**Purpose:** model, migrate, query and protect the data so it stays correct as the product changes. Data outlives every line of code around it.

**When to use:** any work order that touches schemas, migrations, queries, indexes, tenancy, retention, backups or data imports.

## The Iron Law

```
EVERY SCHEMA CHANGE IS A MIGRATION FILE, REVIEWED, REVERSIBLE OR FORWARD-FIXABLE, AND SAFE TO RUN WHILE THE OLD CODE IS STILL SERVING.
```

Deploys are not atomic: for a while, old and new code run against the same database. Migrations must work with both.

## Modeling process

1. **List entities and relationships** from the PRD stories. Write invariants in plain words ("an invoice total equals the sum of its lines", "a user belongs to exactly one org").
2. **Push invariants into the database** where possible: `NOT NULL`, `UNIQUE`, `CHECK`, foreign keys, exclusion constraints. Application checks are a second layer, not the only one.
3. **Choose keys:** surrogate primary keys (UUIDv7, ULID or bigint identity internally); expose opaque IDs in the API. Natural unique keys get a `UNIQUE` constraint.
4. **Types:** `timestamptz` for time (store UTC), integer minor units or `numeric` for money (never float), `text` + `CHECK` or enum tables for statuses, JSONB only for genuinely schemaless parts.
5. **Standard columns:** `id`, `created_at`, `updated_at`; `tenant_id`/`org_id` on tenant data; `version` for optimistic locking where needed.
6. **Normalize first**, denormalize later with a measured reason (and a rule for keeping copies in sync).
7. **Draw it** (Mermaid `erDiagram`) in the RFC for M/L work.

## Migrations: expand / contract

Never do a breaking change in one step. Use expand/contract (a.k.a. parallel change):

| Step | Deploy | Example: rename `name` -> `full_name` |
|---|---|---|
| 1 Expand | Add new structure, nullable / with default | Add column `full_name` |
| 2 Dual-write | Code writes both, reads old | App writes `name` and `full_name` |
| 3 Backfill | Batch job, small chunks, resumable | Copy `name` into `full_name` in batches of ~1-10k rows |
| 4 Switch reads | Code reads new, still writes both | Read `full_name` |
| 5 Contract | Stop writing old, then drop it in a later deploy | Drop `name` |

Lock-safety rules (PostgreSQL terms; check your engine's equivalent):
- Create indexes `CONCURRENTLY` on large tables (outside a transaction).
- Add `NOT NULL`/foreign keys on big tables via `CHECK ... NOT VALID` / `NOT VALID` constraint, then `VALIDATE` separately.
- Set `lock_timeout` and `statement_timeout` in migration sessions so a blocked migration fails fast instead of queueing all traffic.
- Never backfill millions of rows in the migration transaction itself - use a job.
- Changing a column type usually rewrites the table: treat it as expand/contract.

Every migration PR states: estimated rows touched, locks taken, run time on realistic data, rollback or forward-fix plan.

## Queries and indexes

- Every `WHERE`, `JOIN` and `ORDER BY` used by an endpoint is backed by an index; check with `EXPLAIN (ANALYZE, BUFFERS)` on realistic data.
- Composite index column order: equality columns first, then range/sort columns.
- Kill N+1: batch loads (`WHERE id = ANY($1)`), joins, or a dataloader. Test with a query counter in integration tests for list endpoints.
- Select only needed columns on hot paths; no `SELECT *` in API handlers.
- Every list query has a `LIMIT`.
- Use a connection pooler (built-in pool, PgBouncer or the provider's) - especially with serverless.
- Parameterized queries only ([security.md](security.md), A05).

## Transactions and consistency

- Wrap each business operation that writes multiple rows in one transaction; keep transactions short and free of network calls.
- Know your isolation level (Postgres default: Read Committed). Use `SELECT ... FOR UPDATE`, optimistic locking (`version` column), or `SERIALIZABLE` + retry where races matter (balances, inventory, seat counts).
- Uniqueness races are solved by `UNIQUE` constraints + handling the conflict, not by "check then insert".
- Events produced by a write go through the transactional outbox ([architecture.md](architecture.md)).

## Deletion, history, retention

| Need | Pattern |
|---|---|
| Users can undo / "trash" | Soft delete: `deleted_at` + partial indexes `WHERE deleted_at IS NULL`; default scopes in the repository |
| Audit trail | Append-only `audit_events` (who, what, when, before/after) |
| Legal erasure (GDPR right to erasure, etc.) | Hard delete or anonymize personal fields; soft delete alone does not satisfy it |
| Data minimization / retention | Retention period per table; scheduled purge job |

Avoid soft delete by default - it leaks into every query. Use it when the PRD needs undo or recovery.

## Multi-tenancy

Default: shared tables with `tenant_id` on every tenant-owned row.
- `tenant_id` is in every unique constraint and composite index (`UNIQUE (tenant_id, slug)`).
- Enforce scoping in one place: repository layer that requires a tenant context, plus database row-level security (Postgres RLS) as defense in depth for high-stakes data.
- Integration test: user from tenant A requesting tenant B's object gets 404.
- Never cache across tenants; include `tenant_id` in cache keys.
Alternatives (schema- or database-per-tenant): see [architecture.md](architecture.md#multi-tenancy-b2b-saas).

## Personal and sensitive data

- Inventory PII columns in the RFC (what, why, retention).
- Encrypt at rest (provider default) and in transit (TLS); field-level encryption for highly sensitive data (government IDs, health), with keys in a KMS.
- Don't log PII; mask in error reports.
- Seed and test data are synthetic; never copy production PII to dev.

## Backups and recovery

- Managed database with automated daily backups **and point-in-time recovery (PITR)** enabled.
- Define RPO (max data loss) and RTO (max downtime) with the PM; pick backup settings to meet them.
- **Test restores** - a backup you have never restored is a hope. Schedule a restore drill (e.g. quarterly) into a scratch instance and record time taken.
- Before risky migrations or bulk deletes: take a manual snapshot.
- Destructive commands (`DROP`, `TRUNCATE`, `DELETE` without `WHERE`) on shared environments need explicit user approval (a stop condition in SKILL.md rule 7).

## Seed and fixtures

- Idempotent seed script for local dev and previews with realistic volumes for perf checks.
- Test factories per entity; each test creates what it needs (no shared mutable fixtures).

## Checklist

- [ ] Invariants enforced by constraints, not only code.
- [ ] Migration is expand/contract-safe; locks and runtime estimated; rollback/forward-fix stated.
- [ ] New queries have supporting indexes; `EXPLAIN` checked for list endpoints.
- [ ] No N+1; list queries limited.
- [ ] Multi-row writes are transactional; races handled by constraints or locking.
- [ ] Tenant scoping enforced and tested.
- [ ] PII inventoried; not logged; retention defined.
- [ ] Backups + PITR on; restore tested within the last quarter.

## Red flags

| Thought | Reality |
|---|---|
| "I'll just rename the column" | Old code is still running and will crash. Expand/contract. |
| "Validation in the app is enough" | Every other writer (scripts, admin, future services) skips it. Constraints. |
| "Floats are fine for prices" | `0.1 + 0.2`. Integers in minor units. |
| "Backfill in the migration, it's only a few rows" | Check the count in production first. |
| "Add an index later if it's slow" | Then it's slow in production first. Index with the query. |
| "Soft delete everything to be safe" | Every query now has a hidden filter to forget. Use it on purpose. |
| "Backups are on, we're fine" | When did you last restore one? |

## Outputs

- Migration files + updated schema docs/ERD in the RFC.
- ADRs for tenancy model, ID strategy, retention policy.
- Restore drill notes in `docs/superskill/` runbooks ([operations.md](operations.md)).

Related: [backend.md](backend.md), [architecture.md](architecture.md), [api-design.md](api-design.md), [security.md](security.md), [tdd.md](../engineering/tdd.md)
