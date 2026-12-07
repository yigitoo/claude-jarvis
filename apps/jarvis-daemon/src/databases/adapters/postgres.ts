import { DB_TIMEOUT_MAX_MS, type DbColumn, type DbResult } from "@superskill/protocol";
import { splitStatements, stripSql } from "../classify.js";
import { elapsed, quoteIdent, toRow, trimStatement } from "../values.js";
import { CONNECT_TIMEOUT_MS, EXACT_COUNT_BELOW, META_TIMEOUT_MS, type BrowseOptions, type ConnectionSpec, type DbAdapter, type RunOptions } from "./types.js";

/** The parts of node-postgres this adapter uses (a fake stands in for tests). */
export interface PgQuery {
  text: string;
  values?: unknown[];
  rowMode?: "array";
}
export interface PgResultLike {
  command?: string;
  rowCount?: number | null;
  rows: unknown[];
  fields?: { name: string; dataTypeID: number }[];
}
export interface PgClientLike {
  query(q: PgQuery): Promise<PgResultLike | PgResultLike[]>;
  release(destroy?: boolean | Error): void;
}
export interface PgPoolLike {
  connect(): Promise<PgClientLike>;
  end(): Promise<void>;
}
export type PgPoolFactory = (config: Record<string, unknown>) => PgPoolLike;

/** Names for the built-in type oids node-postgres reports. */
const PG_TYPES: Record<number, string> = {
  16: "bool", 17: "bytea", 18: "char", 19: "name", 20: "int8", 21: "int2", 23: "int4", 25: "text", 26: "oid", 114: "json",
  142: "xml", 650: "cidr", 700: "float4", 701: "float8", 790: "money", 869: "inet", 1007: "int4[]", 1009: "text[]", 1016: "int8[]",
  1042: "bpchar", 1043: "varchar", 1082: "date", 1083: "time", 1114: "timestamp", 1184: "timestamptz", 1186: "interval",
  1266: "timetz", 1560: "bit", 1562: "varbit", 1700: "numeric", 2950: "uuid", 3802: "jsonb", 3614: "tsvector",
};

const typeName = (oid: number): string | null => PG_TYPES[oid] ?? null;
/** Of several statements' results, the last one with rows (else the last). */
function lastResult(r: PgResultLike | PgResultLike[]): PgResultLike {
  if (!Array.isArray(r)) return r;
  for (let i = r.length - 1; i >= 0; i--) if ((r[i]!.fields?.length ?? 0) > 0) return r[i]!;
  return r[r.length - 1]!;
}
const CHANGES = new Set(["INSERT", "UPDATE", "DELETE", "MERGE", "COPY"]);
const CURSOR = "jarvis_cursor";

/** A statement Postgres can run under a cursor (so only limit + 1 rows ever leave the server). */
export function cursorable(stmt: string): boolean {
  const first = (stripSql(stmt).trim().split(/[\s(]+/)[0] ?? "").toUpperCase();
  return first === "SELECT" || first === "WITH" || first === "VALUES" || first === "TABLE";
}

export function pgPoolConfig(spec: ConnectionSpec): Record<string, unknown> {
  const ssl = spec.ssl === "off" ? false : { rejectUnauthorized: spec.ssl === "verify" };
  const common = {
    max: 4,
    idleTimeoutMillis: 60_000,
    connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
    // A backstop past the statement_timeout set per query.
    query_timeout: DB_TIMEOUT_MAX_MS + 5_000,
    application_name: "jarvis",
  };
  if (spec.url) return { ...common, connectionString: spec.url, ...(spec.database ? { database: spec.database } : {}), ...(spec.ssl !== "off" ? { ssl } : {}) };
  return { ...common, host: spec.host ?? "localhost", port: spec.port ?? 5432, user: spec.user ?? undefined, password: spec.password ?? undefined, database: spec.database ?? undefined, ssl };
}

/**
 * PostgreSQL. Reads run in a READ ONLY transaction (the server itself refuses writes there) with
 * statement_timeout set; a single SELECT runs under a cursor and fetches limit + 1 rows, so a
 * huge table never comes over the wire whole. Writes run in their own transaction.
 */
export class PostgresAdapter implements DbAdapter {
  constructor(private readonly pool: PgPoolLike) {}

  private async session<T>(write: boolean, timeoutMs: number, fn: (q: (text: string, values?: unknown[]) => Promise<PgResultLike | PgResultLike[]>) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    let broken = false;
    const q = (text: string, values?: unknown[]) => client.query({ text, ...(values ? { values } : {}), rowMode: "array" });
    try {
      await q(write ? "BEGIN" : "BEGIN READ ONLY");
      await q(`SET LOCAL statement_timeout = ${Math.max(1, Math.floor(timeoutMs))}`);
      const out = await fn(q);
      await q(write ? "COMMIT" : "ROLLBACK");
      return out;
    } catch (e) {
      try {
        await q("ROLLBACK");
      } catch {
        broken = true;
      }
      throw e;
    } finally {
      client.release(broken);
    }
  }

  private async meta(text: string, values?: unknown[]): Promise<unknown[][]> {
    return this.session(false, META_TIMEOUT_MS, async (q) => lastResult(await q(text, values)).rows as unknown[][]);
  }

  async test(): Promise<string | null> {
    const rows = await this.meta("SELECT version()");
    return (rows[0]?.[0] as string | undefined) ?? null;
  }

  async databases() {
    const rows = await this.meta("SELECT datname, current_database() FROM pg_database WHERE datallowconn AND NOT datistemplate ORDER BY datname");
    const current = (rows[0]?.[1] as string | undefined) ?? (await this.meta("SELECT current_database()"))[0]?.[0];
    return { databases: rows.map((r) => String(r[0])), current: (current as string | undefined) ?? null };
  }

  async objects() {
    const rows = await this.meta(
      `SELECT current_database(), table_schema, table_name, table_type FROM information_schema.tables
       WHERE table_schema NOT IN ('pg_catalog', 'information_schema') AND table_schema NOT LIKE 'pg_toast%' AND table_schema NOT LIKE 'pg_temp%'
       UNION ALL SELECT current_database(), schemaname, matviewname, 'VIEW' FROM pg_matviews
       ORDER BY 2, 3`,
    );
    const schemas = new Map<string, { name: string; kind: "table" | "view" }[]>();
    for (const [, schema, name, type] of rows as [string, string, string, string][]) {
      const list = schemas.get(schema) ?? [];
      list.push({ name, kind: type === "VIEW" ? "view" : "table" });
      schemas.set(schema, list);
    }
    const database = (rows[0]?.[0] as string | undefined) ?? null;
    return { database, schemas: [...schemas].map(([name, objects]) => ({ name, objects })) };
  }

  async columns(schema: string | null, object: string): Promise<DbColumn[]> {
    const rows = await this.meta(
      `SELECT a.attname, format_type(a.atttypid, a.atttypmod), NOT a.attnotnull, COALESCE(bool_or(i.indisprimary), false)
       FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid JOIN pg_namespace n ON n.oid = c.relnamespace
       LEFT JOIN pg_index i ON i.indrelid = c.oid AND i.indisprimary AND a.attnum = ANY(i.indkey)
       WHERE n.nspname = $1 AND c.relname = $2 AND a.attnum > 0 AND NOT a.attisdropped
       GROUP BY a.attnum, a.attname, a.atttypid, a.atttypmod, a.attnotnull ORDER BY a.attnum`,
      [schema ?? "public", object],
    );
    return rows.map(([name, type, nullable, pk]) => ({ name: String(name), type: (type as string | null) ?? null, nullable: Boolean(nullable), primaryKey: Boolean(pk) }));
  }

  async rows(o: BrowseOptions): Promise<DbResult> {
    const start = performance.now();
    const schema = o.schema ?? "public";
    const table = `${quoteIdent(schema)}.${quoteIdent(o.object)}`;
    const order = o.sort ? ` ORDER BY ${quoteIdent(o.sort)} ${o.dir === "desc" ? "DESC" : "ASC"} NULLS LAST` : "";
    return this.session(false, o.timeoutMs, async (q) => {
      const res = lastResult(await q(`SELECT * FROM ${table}${order} LIMIT $1 OFFSET $2`, [o.limit + 1, o.offset]));
      const est = lastResult(await q("SELECT c.reltuples::bigint FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = $1 AND c.relname = $2", [schema, o.object])).rows[0] as unknown[] | undefined;
      let total = est ? Number(est[0]) : -1;
      let estimated = true;
      // Unanalysed tables say -1 (or 0); small ones are cheap to count exactly.
      if (total < EXACT_COUNT_BELOW) {
        total = Number((lastResult(await q(`SELECT count(*) FROM ${table}`)).rows[0] as unknown[])[0]);
        estimated = false;
      }
      return this.result(res, o.limit, start, { total, estimated });
    });
  }

  async run(query: string, o: RunOptions): Promise<DbResult> {
    const start = performance.now();
    const statements = splitStatements(query);
    return this.session(o.write, o.timeoutMs, async (q) => {
      if (!o.write && statements.length === 1 && cursorable(statements[0]!)) {
        await q(`DECLARE ${CURSOR} NO SCROLL CURSOR FOR ${trimStatement(statements[0]!)}`);
        const res = lastResult(await q(`FETCH FORWARD ${o.limit + 1} FROM ${CURSOR}`));
        return this.result(res, o.limit, start);
      }
      const res = lastResult(await q(query));
      return this.result(res, o.limit, start);
    });
  }

  private result(res: PgResultLike, limit: number, start: number, count?: { total: number; estimated: boolean }): DbResult {
    const rows = res.rows as unknown[][];
    return {
      columns: (res.fields ?? []).map((f) => ({ name: f.name, type: typeName(f.dataTypeID) })),
      rows: rows.slice(0, limit).map(toRow),
      truncated: rows.length > limit,
      affectedRows: CHANGES.has(res.command ?? "") ? (res.rowCount ?? null) : null,
      total: count ? count.total : null,
      totalEstimated: count?.estimated ?? false,
      durationMs: elapsed(start),
    };
  }

  close(): Promise<void> {
    return this.pool.end();
  }
}
