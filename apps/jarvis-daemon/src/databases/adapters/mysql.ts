import type { DbColumn, DbResult } from "@superskill/protocol";
import { elapsed, quoteMysqlIdent, toRow } from "../values.js";
import { CONNECT_TIMEOUT_MS, EXACT_COUNT_BELOW, META_TIMEOUT_MS, type BrowseOptions, type ConnectionSpec, type DbAdapter, type RunOptions } from "./types.js";

/** The parts of mysql2/promise this adapter uses (a fake stands in for tests). */
export interface MysqlQuery {
  sql: string;
  values?: unknown[];
  rowsAsArray?: boolean;
  timeout?: number;
}
export interface MysqlFieldLike {
  name: string;
  type?: number;
  columnType?: number;
}
export interface MysqlHeaderLike {
  affectedRows: number;
}
export interface MysqlConnLike {
  query(q: MysqlQuery): Promise<[unknown[] | MysqlHeaderLike | unknown, MysqlFieldLike[] | undefined]>;
  release(): void;
  destroy(): void;
}
export interface MysqlPoolLike {
  getConnection(): Promise<MysqlConnLike>;
  end(): Promise<void>;
}
export type MysqlPoolFactory = (config: Record<string, unknown>) => MysqlPoolLike;

const MYSQL_TYPES: Record<number, string> = {
  0: "decimal", 1: "tinyint", 2: "smallint", 3: "int", 4: "float", 5: "double", 7: "timestamp", 8: "bigint", 9: "mediumint",
  10: "date", 11: "time", 12: "datetime", 13: "year", 15: "varchar", 16: "bit", 245: "json", 246: "decimal", 247: "enum",
  248: "set", 249: "tinyblob", 250: "mediumblob", 251: "longblob", 252: "blob", 253: "varchar", 254: "char", 255: "geometry",
};
const fieldType = (f: MysqlFieldLike): string | null => MYSQL_TYPES[f.columnType ?? f.type ?? -1] ?? null;

export function mysqlPoolConfig(spec: ConnectionSpec): Record<string, unknown> {
  const ssl = spec.ssl === "off" ? undefined : { rejectUnauthorized: spec.ssl === "verify" };
  const common = {
    connectionLimit: 4,
    maxIdle: 2,
    idleTimeout: 60_000,
    connectTimeout: CONNECT_TIMEOUT_MS,
    // Exact digits: 64-bit integers and decimals come back as text.
    supportBigNumbers: true,
    bigNumberStrings: true,
    multipleStatements: false,
    ...(ssl ? { ssl } : {}),
  };
  if (spec.url) return { ...common, uri: spec.url, ...(spec.database ? { database: spec.database } : {}) };
  return { ...common, host: spec.host ?? "localhost", port: spec.port ?? 3306, user: spec.user ?? undefined, password: spec.password ?? undefined, database: spec.database ?? undefined };
}

const isRows = (r: unknown): r is unknown[][] => Array.isArray(r);

/**
 * MySQL and MariaDB. Reads run with the session and the transaction set READ ONLY, the row cap
 * enforced by the server (sql_select_limit = limit + 1) and max_execution_time where the server
 * has it; the driver's own timeout backs both up. One statement per call.
 */
export class MysqlAdapter implements DbAdapter {
  constructor(
    private readonly pool: MysqlPoolLike,
    private readonly database: string | null,
  ) {}

  private async session<T>(o: { write: boolean; timeoutMs: number; limit?: number }, fn: (q: (sql: string, values?: unknown[]) => Promise<[unknown, MysqlFieldLike[] | undefined]>) => Promise<T>): Promise<T> {
    const conn = await this.pool.getConnection();
    let broken = false;
    const q = (sql: string, values?: unknown[]) => conn.query({ sql, ...(values ? { values } : {}), rowsAsArray: true, timeout: o.timeoutMs + 2_000 });
    const quiet = async (sql: string) => {
      try {
        await q(sql);
      } catch {
        // MariaDB has no max_execution_time; the driver timeout still applies.
      }
    };
    try {
      await quiet(`SET SESSION max_execution_time = ${Math.floor(o.timeoutMs)}`);
      if (o.limit !== undefined) await q(`SET SESSION sql_select_limit = ${Math.floor(o.limit) + 1}`);
      if (o.write) return await fn(q);
      await q("SET SESSION TRANSACTION READ ONLY");
      await q("START TRANSACTION READ ONLY");
      try {
        return await fn(q);
      } finally {
        await q("ROLLBACK");
      }
    } catch (e) {
      broken = true;
      throw e;
    } finally {
      if (broken) conn.destroy();
      else {
        // Back to defaults before the connection goes back to the pool.
        try {
          await q("SET SESSION sql_select_limit = DEFAULT");
          await q("SET SESSION TRANSACTION READ WRITE");
          await quiet("SET SESSION max_execution_time = DEFAULT");
          conn.release();
        } catch {
          conn.destroy();
        }
      }
    }
  }

  private async meta(sql: string, values?: unknown[]): Promise<unknown[][]> {
    return this.session({ write: false, timeoutMs: META_TIMEOUT_MS }, async (q) => {
      const [rows] = await q(sql, values);
      return isRows(rows) ? rows : [];
    });
  }

  async test(): Promise<string | null> {
    const rows = await this.meta("SELECT VERSION()");
    return rows[0]?.[0] === undefined ? null : `MySQL ${String(rows[0][0])}`;
  }

  async databases() {
    const rows = await this.meta("SHOW DATABASES");
    const current = (await this.meta("SELECT DATABASE()"))[0]?.[0];
    return { databases: rows.map((r) => String(r[0])), current: current == null ? this.database : String(current) };
  }

  private async current(): Promise<string | null> {
    if (this.database) return this.database;
    const v = (await this.meta("SELECT DATABASE()"))[0]?.[0];
    return v == null ? null : String(v);
  }

  async objects() {
    const database = await this.current();
    if (!database) return { database: null, schemas: [] };
    const rows = await this.meta("SELECT TABLE_NAME, TABLE_TYPE FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? ORDER BY TABLE_NAME", [database]);
    return { database, schemas: [{ name: database, objects: rows.map(([name, type]) => ({ name: String(name), kind: String(type).includes("VIEW") ? ("view" as const) : ("table" as const) })) }] };
  }

  async columns(schema: string | null, object: string): Promise<DbColumn[]> {
    const db = schema ?? (await this.current());
    const rows = await this.meta(
      "SELECT COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_KEY FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? ORDER BY ORDINAL_POSITION",
      [db, object],
    );
    return rows.map(([name, type, nullable, key]) => ({ name: String(name), type: type == null ? null : String(type), nullable: nullable === "YES", primaryKey: key === "PRI" }));
  }

  async rows(o: BrowseOptions): Promise<DbResult> {
    const start = performance.now();
    const db = o.schema ?? (await this.current());
    const table = db ? `${quoteMysqlIdent(db)}.${quoteMysqlIdent(o.object)}` : quoteMysqlIdent(o.object);
    const order = o.sort ? ` ORDER BY ${quoteMysqlIdent(o.sort)} ${o.dir === "desc" ? "DESC" : "ASC"}` : "";
    return this.session({ write: false, timeoutMs: o.timeoutMs }, async (q) => {
      const [rows, fields] = await q(`SELECT * FROM ${table}${order} LIMIT ? OFFSET ?`, [o.limit + 1, o.offset]);
      const [est] = await q("SELECT TABLE_ROWS FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?", [db, o.object]);
      let total = Number((isRows(est) ? est[0]?.[0] : null) ?? -1);
      let estimated = true;
      if (!(total >= EXACT_COUNT_BELOW)) {
        const [count] = await q(`SELECT COUNT(*) FROM ${table}`);
        total = Number(isRows(count) ? count[0]?.[0] : 0);
        estimated = false;
      }
      return this.result(rows, fields, o.limit, start, { total, estimated });
    });
  }

  async run(query: string, o: RunOptions): Promise<DbResult> {
    const start = performance.now();
    return this.session({ write: o.write, timeoutMs: o.timeoutMs, limit: o.limit }, async (q) => {
      const [rows, fields] = await q(query);
      return this.result(rows, fields, o.limit, start);
    });
  }

  private result(rows: unknown, fields: MysqlFieldLike[] | undefined, limit: number, start: number, count?: { total: number; estimated: boolean }): DbResult {
    if (!isRows(rows)) {
      const header = rows as Partial<MysqlHeaderLike> | undefined;
      return { columns: [], rows: [], truncated: false, affectedRows: header?.affectedRows ?? null, total: null, totalEstimated: false, durationMs: elapsed(start) };
    }
    return {
      columns: (fields ?? []).map((f) => ({ name: f.name, type: fieldType(f) })),
      rows: rows.slice(0, limit).map(toRow),
      truncated: rows.length > limit,
      affectedRows: null,
      total: count ? count.total : null,
      totalEstimated: count?.estimated ?? false,
      durationMs: elapsed(start),
    };
  }

  close(): Promise<void> {
    return this.pool.end();
  }
}
