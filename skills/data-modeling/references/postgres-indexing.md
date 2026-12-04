# PostgreSQL Indexing and Query Plans

Index for the queries the endpoints actually run - not for columns that "look important". Verify every index with a plan on realistic data volume.

## 1. Workflow

1. List the query shapes from the contract (filters, sorts, pagination) and the jobs.
2. Write the SQL (or log what the ORM generates).
3. Seed production-like volume and distribution (a 1k-row table hides every problem).
4. `EXPLAIN (ANALYZE, BUFFERS)`; read it bottom-up.
5. Add the smallest index that turns the plan into an index scan with few buffers.
6. Re-run; record before/after (time, buffers) in the work-order report.
7. After a business cycle in production, check usage and drop unused indexes.

## 2. Index types

| Type | Use for | Example |
|---|---|---|
| B-tree (default) | Equality, range, sorting, prefix `LIKE 'abc%'` (with `text_pattern_ops` or C collation) | `(tenant_id, created_at DESC, id DESC)` |
| GIN | JSONB containment/keys, arrays, full-text (`tsvector`), trigram (`pg_trgm`) | `USING gin (attributes jsonb_path_ops)` |
| GiST | Ranges, geometry (PostGIS), exclusion constraints, nearest-neighbour | `EXCLUDE USING gist (room_id WITH =, during WITH &&)` |
| BRIN | Huge append-only tables where values correlate with physical order (time series) | `USING brin (created_at)` |
| HNSW / IVFFlat (pgvector) | Approximate nearest-neighbour on embeddings | `USING hnsw (embedding vector_cosine_ops)` |
| Hash | Equality only; rarely better than B-tree | - |

## 3. Composite index column order

Rule of thumb: **equality columns first, then the range or sort column, then a tie-breaker.**

```sql
-- Query: WHERE tenant_id = $1 AND status = $2 ORDER BY created_at DESC, id DESC LIMIT 25
CREATE INDEX CONCURRENTLY invoices_t_s_c ON invoices (tenant_id, status, created_at DESC, id DESC);
```

- The index serves `WHERE tenant_id = ?` alone, and `tenant_id + status`, but not `status` alone (leading column missing).
- Sort direction matters only when mixing directions (`a ASC, b DESC`); a B-tree can be scanned backwards.
- For cursor pagination `WHERE (created_at, id) < ($1, $2)`, the row comparison uses the same index.

## 4. Partial, expression and covering indexes

```sql
-- hot subset only: smaller, faster, cheaper to maintain
CREATE INDEX CONCURRENTLY projects_active ON projects (tenant_id, created_at DESC) WHERE archived_at IS NULL;

-- unique among non-deleted rows (soft delete)
CREATE UNIQUE INDEX CONCURRENTLY users_email_live ON users (lower(email)) WHERE deleted_at IS NULL;

-- expression must match the query exactly: WHERE lower(email) = lower($1)
CREATE INDEX CONCURRENTLY users_lower_email ON users (lower(email));

-- covering: index-only scan for a hot list that needs two extra columns
CREATE INDEX CONCURRENTLY orders_t_c_inc ON orders (tenant_id, created_at DESC) INCLUDE (status, total_minor);
```

Index-only scans also need a well-vacuumed table (visibility map); check `Heap Fetches` in the plan.

## 5. Reading EXPLAIN

```sql
EXPLAIN (ANALYZE, BUFFERS, SETTINGS)
SELECT id, status, created_at FROM invoices
WHERE tenant_id = '...' AND status = 'open'
ORDER BY created_at DESC, id DESC LIMIT 25;
```

| Look for | Meaning | Usual fix |
|---|---|---|
| `Seq Scan` on a large table with a selective filter | No usable index | Composite index matching the filter + sort |
| `Sort` above a scan with `LIMIT` | Index does not provide the order | Add sort columns to the index in order |
| `rows=` estimate far from `actual rows=` | Stale or insufficient statistics | `ANALYZE`; `CREATE STATISTICS` for correlated columns; raise statistics target |
| `Buffers: shared read=` large | Data not in cache, lots of I/O | Narrower index, covering index, fewer columns |
| `Rows Removed by Filter` large | Index finds too much, filter discards it | Move the filter column into the index or make it partial |
| `Nested Loop` with a high loop count over a seq scan | Missing index on the join key | Index the FK column |
| `Heap Fetches` high on Index Only Scan | Visibility map stale | Tune autovacuum for the table |

Never run `EXPLAIN ANALYZE` on a data-modifying statement in production without wrapping it in a transaction you roll back - it executes the statement.

## 6. Full-text and fuzzy search (before reaching for a search engine)

```sql
ALTER TABLE articles ADD COLUMN search tsvector
  GENERATED ALWAYS AS (setweight(to_tsvector('english', coalesce(title,'')), 'A') ||
                       setweight(to_tsvector('english', coalesce(body,'')),  'B')) STORED;
CREATE INDEX CONCURRENTLY articles_search ON articles USING gin (search);

SELECT id, title, ts_rank_cd(search, q) AS rank
FROM articles, websearch_to_tsquery('english', $1) q
WHERE tenant_id = $2 AND search @@ q
ORDER BY rank DESC LIMIT 20;

-- typo-tolerant name lookup
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX CONCURRENTLY customers_name_trgm ON customers USING gin (name gin_trgm_ops);
SELECT id, name FROM customers WHERE tenant_id = $1 AND name % $2 ORDER BY similarity(name, $2) DESC LIMIT 10;
```

Adding a stored generated column rewrites the table - on a big table, use a regular column + trigger/backfill via expand/contract instead.

## 7. Vector search (pgvector)

```sql
CREATE EXTENSION IF NOT EXISTS vector;
CREATE TABLE chunks (id uuid PRIMARY KEY, tenant_id uuid NOT NULL, doc_id uuid NOT NULL,
                     content text NOT NULL, embedding vector(1536) NOT NULL);
CREATE INDEX CONCURRENTLY chunks_embedding ON chunks USING hnsw (embedding vector_cosine_ops);
CREATE INDEX CONCURRENTLY chunks_tenant ON chunks (tenant_id);

SELECT id, content FROM chunks
WHERE tenant_id = $1
ORDER BY embedding <=> $2      -- cosine distance
LIMIT 20;
```

Filtering by tenant with an ANN index can return fewer than `LIMIT` rows (the index finds neighbours first, then the filter removes others). Mitigations: raise `hnsw.ef_search`, use iterative index scans if your pgvector version supports them, partition or partial-index per large tenant, or over-fetch and re-filter. Check the pgvector release notes for your version. Retrieval design: `building-ai-features` `references/rag.md`.

## 8. Diagnostics queries

```sql
-- slowest statements by total time (requires pg_stat_statements)
SELECT calls, round(total_exec_time) AS total_ms, round(mean_exec_time,1) AS mean_ms, rows, left(query, 120)
FROM pg_stat_statements ORDER BY total_exec_time DESC LIMIT 20;

-- unused indexes (check after a full business cycle; replicas have their own stats)
SELECT schemaname, relname, indexrelname, idx_scan, pg_size_pretty(pg_relation_size(indexrelid)) AS size
FROM pg_stat_user_indexes WHERE idx_scan = 0 ORDER BY pg_relation_size(indexrelid) DESC;

-- tables read mostly by sequential scans
SELECT relname, seq_scan, idx_scan, n_live_tup FROM pg_stat_user_tables
WHERE seq_scan > idx_scan AND n_live_tup > 100000 ORDER BY seq_scan DESC;

-- foreign keys without an index on the referencing column (first column check)
SELECT c.conrelid::regclass AS tbl, a.attname AS col
FROM pg_constraint c JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
WHERE c.contype = 'f' AND NOT EXISTS (
  SELECT 1 FROM pg_index i WHERE i.indrelid = c.conrelid AND i.indkey[0] = c.conkey[1]);

-- who is blocking whom
SELECT pid, pg_blocking_pids(pid) AS blocked_by, state, wait_event_type, left(query, 100)
FROM pg_stat_activity WHERE cardinality(pg_blocking_pids(pid)) > 0;

-- invalid indexes left by a failed CONCURRENTLY build
SELECT indexrelid::regclass FROM pg_index WHERE NOT indisvalid;
```

## 9. N+1 detection

Symptom: one request issues 1 + N similar queries (`SELECT ... WHERE project_id = $1` repeated). Find it in traces (many identical DB spans under one request) or `pg_stat_statements` (huge `calls`, tiny `mean`). Fix with a join, `WHERE id = ANY($1)` batch load, or the ORM's eager-loading / dataloader pattern. Add a test asserting the query count for the endpoint if regressions recur.

## 10. Index hygiene rules

- Every index has a query that needs it (name it in the migration comment).
- Prefer one good composite index over several single-column ones.
- Drop duplicates and prefixes of other indexes (`(a)` is redundant next to `(a, b)` unless uniqueness or size matters).
- Write-heavy tables: every extra index slows every insert/update; measure.
- Rebuild bloated indexes with `REINDEX INDEX CONCURRENTLY` (PG 12+).
