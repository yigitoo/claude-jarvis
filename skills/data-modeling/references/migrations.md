# Safe Migrations - Expand/Contract Worked Example

PostgreSQL. The pattern is the same in MySQL (use online DDL / gh-ost / pt-online-schema-change for big tables) and other relational stores.

## Why expand/contract

During a rolling, blue/green or canary deploy, version N and N+1 of the app run against the same database at the same time - for minutes, sometimes hours if a rollback happens. A migration is safe only if **both** versions work before and after it runs. That forces breaking changes to be split across releases:

```
EXPAND   - add new structures, compatible with old code
MIGRATE  - new code writes both / backfill / switch reads
CONTRACT - remove old structures once no running code uses them
```

## Lock safety basics

Most `ALTER TABLE` forms take an `ACCESS EXCLUSIVE` lock. The DDL itself may be instant, but it must **wait** for running transactions on the table, and while it waits every new query on that table queues behind it. A 30-second report query + an instant `ALTER` = a 30-second outage.

```sql
SET lock_timeout = '5s';        -- give up instead of blocking traffic; retry later
SET statement_timeout = '15min';-- cap runaway statements in the migration session
```

Retry failed-on-lock migrations in a loop with backoff from the migration runner, not by hand at peak.

| Operation | Locking / cost (PG 11+) | Safe form |
|---|---|---|
| `ADD COLUMN` nullable, or with a non-volatile default | Metadata only, brief lock | Fine with `lock_timeout` |
| `ADD COLUMN ... DEFAULT now()`/`gen_random_uuid()` (volatile) | Table rewrite | Add nullable, backfill, then set default |
| `SET NOT NULL` | Full scan under exclusive lock | Add `CHECK (col IS NOT NULL) NOT VALID`, `VALIDATE`, then `SET NOT NULL` (PG 12+ skips the scan), drop the check |
| `ADD FOREIGN KEY` / `ADD CHECK` | Validation scan | `NOT VALID`, then `VALIDATE CONSTRAINT` (lighter lock) |
| `CREATE INDEX` | Blocks writes for the build | `CREATE INDEX CONCURRENTLY` (no transaction block) |
| `ADD UNIQUE` constraint | Index build under lock | `CREATE UNIQUE INDEX CONCURRENTLY`, then `ADD CONSTRAINT ... UNIQUE USING INDEX` |
| `ALTER COLUMN TYPE` | Usually a rewrite | New column + backfill (expand/contract) |
| `RENAME COLUMN` | Instant, but breaks old code | New column + dual write, or a view, across releases |
| `DROP COLUMN` | Instant (marks dropped) | Only after no code reads/writes it; beware ORMs selecting `*` |

`CREATE INDEX CONCURRENTLY` can fail and leave an `INVALID` index; check `pg_index.indisvalid` and drop/recreate. Most migration tools need a flag to run a migration outside a transaction (e.g. a "no transaction" directive); check yours.

## Worked example: `customers.name` -> `first_name` + `last_name`

Starting state: `customers(id, tenant_id, name text NOT NULL, ...)`, 40M rows, API returns `name`.

### Release 1 - Expand

Migration:

```sql
SET lock_timeout = '5s';
ALTER TABLE customers ADD COLUMN first_name text;   -- nullable: metadata-only
ALTER TABLE customers ADD COLUMN last_name  text;
```

Code (v1):
- Writes `name` **and** `first_name`/`last_name` on every insert/update (dual write).
- Reads still use `name`.
- The API contract adds `firstName`/`lastName` as optional fields (additive; `api-design`).

Old code (v0) still works: it ignores the new columns.

### Release 2 - Backfill (a job, not a migration)

Run as a background job or one-off script, idempotent and resumable, outside the deploy step:

```sql
-- repeat until 0 rows updated; sleep 100-500 ms between batches; watch replication lag
WITH batch AS (
  SELECT id FROM customers
  WHERE first_name IS NULL
  ORDER BY id
  LIMIT 5000
  FOR UPDATE SKIP LOCKED
)
UPDATE customers c
SET first_name = split_part(c.name, ' ', 1),
    last_name  = NULLIF(substr(c.name, length(split_part(c.name, ' ', 1)) + 2), '')
FROM batch WHERE c.id = batch.id;
```

Rules: small batches (short locks, small WAL bursts), progress logged, pause if replica lag or p95 rises, verify with a count at the end:

```sql
SELECT count(*) FROM customers WHERE first_name IS NULL;  -- must be 0
```

### Release 3 - Switch reads, tighten

Migration:

```sql
SET lock_timeout = '5s';
ALTER TABLE customers ADD CONSTRAINT customers_first_name_nn CHECK (first_name IS NOT NULL) NOT VALID;
ALTER TABLE customers VALIDATE CONSTRAINT customers_first_name_nn;   -- scan without blocking writes
ALTER TABLE customers ALTER COLUMN first_name SET NOT NULL;          -- PG 12+: uses the valid check, no scan
ALTER TABLE customers DROP CONSTRAINT customers_first_name_nn;
```

Code (v3):
- Reads `first_name`/`last_name`.
- Still writes `name` (v2 may still be running during this deploy, and you may roll back to it).
- API marks `name` `deprecated: true` and sends `Deprecation`/`Sunset` headers.

### Release 4 - Contract

Only after v3 has run everywhere, nothing reads `name` (grep the code, check query logs / `pg_stat_statements`), and the API sunset date has passed:

Code (v4): stops writing `name`. Deploy. Then, in the **next** release:

```sql
SET lock_timeout = '5s';
ALTER TABLE customers DROP COLUMN name;
```

Why the extra release: if v4's migration dropped the column while v3 instances were still running mid-deploy, their writes to `name` would fail.

## Backfill job template (TS)

```ts
export async function backfill({ batch = 5000, pauseMs = 200, maxLagSec = 5 } = {}) {
  for (;;) {
    const lag = await replicaLagSeconds();
    if (lag > maxLagSec) { await sleep(5000); continue; }
    const { rowCount } = await db.query(BACKFILL_SQL, [batch]);
    log.info({ rowCount }, "backfill batch");
    if (rowCount === 0) break;
    await sleep(pauseMs);
  }
}
```

## Rollback vs forward-fix

- Schema-only expand steps can be rolled back by simply redeploying the old code - the new columns are ignored.
- Once data has been transformed or old data dropped, a down-migration usually cannot restore it. Plan a **forward fix** and take a snapshot (or confirm PITR coverage) before destructive steps.
- Never run `down` migrations in production as an incident response unless they were tested on a copy.

## Data migrations vs schema migrations

| Kind | Where | Why |
|---|---|---|
| Schema (DDL) | Migration tool, in CD before the new code | Versioned, fast, reviewed |
| Small data fix (< ~10k rows) | Migration, same release | Simple |
| Large backfill | Background job / script, after expand, before contract | Long-running, throttled, resumable |

## Migration review checklist

- [ ] Works with the currently deployed code (old version) and the new one
- [ ] `lock_timeout` set; no long scan under an exclusive lock
- [ ] Indexes `CONCURRENTLY`; constraints `NOT VALID` + `VALIDATE`
- [ ] No volatile default on `ADD COLUMN` for a big table
- [ ] Backfill separate, batched, idempotent, observable
- [ ] Ran on a fresh DB in CI and on production-like volume (timed)
- [ ] Snapshot/PITR confirmed before destructive steps; forward-fix plan written
- [ ] Contract step scheduled in a later release, with the evidence that nothing reads the old structure

## Tooling notes

- Linters that flag unsafe migrations exist (e.g. squawk for Postgres SQL, strong_migrations for Rails); add one to CI if the project's tool supports it.
- ORMs that generate migrations (Prisma, Drizzle, Django, Alembic autogenerate) produce unsafe forms for big tables by default (plain `CREATE INDEX`, `SET NOT NULL`). Review the generated SQL and hand-edit.
