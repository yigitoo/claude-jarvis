import { Worker } from "node:worker_threads";
import type { DbColumn, DbResult } from "@superskill/protocol";
import { splitStatements } from "../classify.js";
import { elapsed, quoteIdent, toRow } from "../values.js";
import { META_TIMEOUT_MS, type BrowseOptions, type DbAdapter, type RunOptions } from "./types.js";

export interface SqliteJob {
  file: string;
  readOnly: boolean;
  /** Run in order; the last one's rows come back. */
  statements: { sql: string; params?: (string | number | null)[]; /** BEGIN/COMMIT: run, not reported. */ control?: boolean }[];
  limit: number;
}
export interface SqliteOutcome {
  columns: { name: string; type: string | null }[];
  rows: unknown[][];
  truncated: boolean;
  changes: number | null;
}
/** Runs a job, giving up (and stopping the work) after timeoutMs. */
export type SqliteRunner = (job: SqliteJob, timeoutMs: number) => Promise<SqliteOutcome>;

/**
 * The worker's code. node:sqlite is synchronous: run on the daemon's thread, one slow query would
 * stall every request on the hub. In a worker it can be stopped outright at its timeout.
 */
const WORKER_SOURCE = `
const { parentPort, workerData } = require("node:worker_threads");
const { DatabaseSync } = require("node:sqlite");
const job = workerData;
let db;
try {
  db = new DatabaseSync(job.file, { readOnly: job.readOnly, open: true });
  db.exec("PRAGMA busy_timeout = 3000");
  let out = { columns: [], rows: [], truncated: false, changes: null };
  job.statements.forEach((s, i) => {
    if (s.control) { db.exec(s.sql); return; }
    const stmt = db.prepare(s.sql);
    const params = s.params || [];
    const cols = stmt.columns();
    if (cols.length === 0) {
      const r = stmt.run(...params);
      out = { columns: [], rows: [], truncated: false, changes: Number(r.changes) };
      return;
    }
    stmt.setReturnArrays(true);
    // Integers past 2^53 would throw (or lose digits) as numbers: read all as bigints, keep the safe ones as numbers.
    stmt.setReadBigInts(true);
    const small = (v) => (typeof v === "bigint" && v <= 9007199254740991n && v >= -9007199254740991n ? Number(v) : v);
    const rows = [];
    let truncated = false;
    for (const row of stmt.iterate(...params)) {
      if (rows.length >= job.limit) { truncated = true; break; }
      rows.push(row.map(small));
    }
    out = { columns: cols.map((c) => ({ name: c.name, type: c.type || null })), rows, truncated, changes: null };
  });
  parentPort.postMessage({ ok: true, out });
} catch (e) {
  parentPort.postMessage({ ok: false, message: e && e.message ? e.message : String(e) });
} finally {
  try { if (db && db.isOpen) db.close(); } catch {}
}
`;

export const workerSqliteRunner: SqliteRunner = (job, timeoutMs) =>
  new Promise((resolve, reject) => {
    const worker = new Worker(WORKER_SOURCE, { eval: true, workerData: job });
    let done = false;
    const finish = (fn: () => void) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      fn();
      void worker.terminate();
    };
    const timer = setTimeout(() => finish(() => reject(new Error(`Query timed out after ${Math.round(timeoutMs / 1000)} s`))), timeoutMs);
    worker.once("message", (m: { ok: true; out: SqliteOutcome } | { ok: false; message: string }) => finish(() => (m.ok ? resolve(m.out) : reject(new Error(m.message)))));
    worker.once("error", (e) => finish(() => reject(e)));
    worker.once("exit", (code) => finish(() => reject(new Error(`SQLite worker stopped (${code})`))));
  });

/**
 * SQLite, from a file on the hub. Reads open the file read-only, so the engine itself refuses
 * writes. Every call runs in a worker that is stopped at its timeout.
 */
export class SqliteAdapter implements DbAdapter {
  constructor(
    private readonly file: string,
    private readonly runner: SqliteRunner = workerSqliteRunner,
  ) {}

  private exec(sql: string, params: (string | number | null)[] = [], limit = 100_000, timeoutMs = META_TIMEOUT_MS): Promise<SqliteOutcome> {
    return this.runner({ file: this.file, readOnly: true, statements: [{ sql, params }], limit }, timeoutMs);
  }

  async test(): Promise<string | null> {
    const r = await this.exec("SELECT sqlite_version()");
    return `SQLite ${String(r.rows[0]?.[0] ?? "")}`.trim();
  }

  async databases() {
    return { databases: ["main"], current: "main" };
  }

  async objects() {
    const r = await this.exec("SELECT name, type FROM sqlite_schema WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite_%' ORDER BY name");
    return { database: "main", schemas: [{ name: "main", objects: r.rows.map(([name, type]) => ({ name: String(name), kind: type === "view" ? ("view" as const) : ("table" as const) })) }] };
  }

  async columns(_schema: string | null, object: string): Promise<DbColumn[]> {
    const r = await this.exec('SELECT name, type, "notnull", pk FROM pragma_table_info(?)', [object]);
    return r.rows.map(([name, type, notnull, pk]) => ({ name: String(name), type: type ? String(type) : null, nullable: !Number(notnull), primaryKey: Number(pk) > 0 }));
  }

  async rows(o: BrowseOptions): Promise<DbResult> {
    const start = performance.now();
    const table = quoteIdent(o.object);
    const order = o.sort ? ` ORDER BY ${quoteIdent(o.sort)} ${o.dir === "desc" ? "DESC" : "ASC"}` : "";
    const page = await this.runner(
      { file: this.file, readOnly: true, statements: [{ sql: `SELECT * FROM ${table}${order} LIMIT ? OFFSET ?`, params: [o.limit + 1, o.offset] }], limit: o.limit },
      o.timeoutMs,
    );
    const count = await this.exec(`SELECT count(*) FROM ${table}`, [], 1, o.timeoutMs);
    return { columns: page.columns, rows: page.rows.map(toRow), truncated: page.truncated, affectedRows: null, total: Number(count.rows[0]?.[0] ?? 0), totalEstimated: false, durationMs: elapsed(start) };
  }

  async run(query: string, o: RunOptions): Promise<DbResult> {
    const start = performance.now();
    const statements = splitStatements(query).map((sql) => ({ sql }));
    // Writes: all of it or none of it.
    const job = o.write ? [{ sql: "BEGIN IMMEDIATE", control: true }, ...statements, { sql: "COMMIT", control: true }] : statements;
    const out = await this.runner({ file: this.file, readOnly: !o.write, statements: job, limit: o.limit }, o.timeoutMs);
    return { columns: out.columns, rows: out.rows.map(toRow), truncated: out.truncated, affectedRows: out.changes, total: null, totalEstimated: false, durationMs: elapsed(start) };
  }

  async close(): Promise<void> {
    // Nothing held open between calls.
  }
}
