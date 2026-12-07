import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";
import { BSON } from "mongodb";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MongoAdapter, mongoUrlAndOptions, type MongoClientLike, type MongoCollectionLike } from "../src/databases/adapters/mongodb.js";
import { MysqlAdapter, mysqlPoolConfig, type MysqlConnLike } from "../src/databases/adapters/mysql.js";
import { PostgresAdapter, pgPoolConfig, type PgQuery, type PgResultLike } from "../src/databases/adapters/postgres.js";
import { SqliteAdapter } from "../src/databases/adapters/sqlite.js";
import { toCell } from "../src/databases/values.js";
import { tmpDir } from "./helpers.js";

const cleanups: Array<() => void> = [];
afterEach(() => {
  for (const c of cleanups.splice(0)) c();
});

const spec = { host: "db.local", port: null, user: "app", password: "pw", database: "shop", file: null, ssl: "off" as const, url: null };

// ---------- PostgreSQL ----------

function fakePg(answer: (text: string, values?: unknown[]) => PgResultLike | Error) {
  const log: PgQuery[] = [];
  const released: unknown[] = [];
  const pool = {
    connect: async () => ({
      query: async (q: PgQuery) => {
        log.push(q);
        const r = answer(q.text, q.values);
        if (r instanceof Error) throw r;
        return r;
      },
      release: (d?: unknown) => void released.push(d),
    }),
    end: vi.fn(async () => undefined),
  };
  return { adapter: new PostgresAdapter(pool), log, released, pool };
}
const empty: PgResultLike = { rows: [], fields: [] };

describe("PostgreSQL adapter", () => {
  it("reads in a READ ONLY transaction with a statement timeout, through a cursor capped at limit + 1", async () => {
    const { adapter, log, released } = fakePg((t) =>
      t.startsWith("FETCH") ? { command: "FETCH", rows: [[1, "a"], [2, "b"], [3, "c"]], fields: [{ name: "id", dataTypeID: 23 }, { name: "name", dataTypeID: 25 }] } : empty,
    );
    const r = await adapter.run("SELECT id, name FROM users;", { limit: 2, timeoutMs: 5000, write: false });
    expect(log.map((q) => q.text)).toEqual([
      "BEGIN READ ONLY",
      "SET LOCAL statement_timeout = 5000",
      "DECLARE jarvis_cursor NO SCROLL CURSOR FOR SELECT id, name FROM users",
      "FETCH FORWARD 3 FROM jarvis_cursor",
      "ROLLBACK",
    ]);
    expect(log.every((q) => q.rowMode === "array")).toBe(true);
    expect(r).toMatchObject({ columns: [{ name: "id", type: "int4" }, { name: "name", type: "text" }], rows: [[1, "a"], [2, "b"]], truncated: true, affectedRows: null });
    expect(released).toEqual([false]);
  });

  it("runs statements that can't take a cursor as they are, still read-only", async () => {
    const { adapter, log } = fakePg((t) => (t === "SHOW search_path" ? { command: "SHOW", rows: [["public"]], fields: [{ name: "search_path", dataTypeID: 25 }] } : empty));
    const r = await adapter.run("SHOW search_path", { limit: 10, timeoutMs: 1000, write: false });
    expect(log.map((q) => q.text)).toEqual(["BEGIN READ ONLY", "SET LOCAL statement_timeout = 1000", "SHOW search_path", "ROLLBACK"]);
    expect(r.rows).toEqual([["public"]]);
  });

  it("commits writes in their own transaction and reports changed rows", async () => {
    const { adapter, log } = fakePg((t) => (t.startsWith("UPDATE") ? { command: "UPDATE", rowCount: 7, rows: [], fields: [] } : empty));
    const r = await adapter.run("UPDATE t SET a = 1 WHERE b", { limit: 10, timeoutMs: 1000, write: true });
    expect(log.map((q) => q.text)).toEqual(["BEGIN", "SET LOCAL statement_timeout = 1000", "UPDATE t SET a = 1 WHERE b", "COMMIT"]);
    expect(r.affectedRows).toBe(7);
  });

  it("rolls back on an error and hands back the connection", async () => {
    const { adapter, log, released } = fakePg((t) => (t.startsWith("DECLARE") ? new Error('relation "nope" does not exist') : empty));
    await expect(adapter.run("SELECT * FROM nope", { limit: 10, timeoutMs: 1000, write: false })).rejects.toThrow(/does not exist/);
    expect(log.at(-1)!.text).toBe("ROLLBACK");
    expect(released).toEqual([false]);
  });

  it("browses with quoted identifiers, a page of limit + 1 and an exact count for small tables", async () => {
    const { adapter, log } = fakePg((t) => {
      if (t.startsWith("SELECT * FROM")) return { command: "SELECT", rows: [[1], [2]], fields: [{ name: "id", dataTypeID: 23 }] };
      if (t.includes("reltuples")) return { rows: [[-1]], fields: [{ name: "reltuples", dataTypeID: 20 }] };
      if (t.startsWith("SELECT count(*)")) return { rows: [["2"]], fields: [{ name: "count", dataTypeID: 20 }] };
      return empty;
    });
    const r = await adapter.rows({ schema: 'we"ird', object: "Orders", offset: 20, limit: 10, sort: "id", dir: "desc", timeoutMs: 3000 });
    const select = log.find((q) => q.text.startsWith("SELECT * FROM"))!;
    expect(select.text).toBe('SELECT * FROM "we""ird"."Orders" ORDER BY "id" DESC NULLS LAST LIMIT $1 OFFSET $2');
    expect(select.values).toEqual([11, 20]);
    expect(r).toMatchObject({ total: 2, totalEstimated: false, truncated: false });
  });

  it("builds pool settings from a spec or a connection string", () => {
    expect(pgPoolConfig(spec)).toMatchObject({ host: "db.local", port: 5432, user: "app", password: "pw", database: "shop", ssl: false });
    expect(pgPoolConfig({ ...spec, url: "postgres://u:p@h/db", ssl: "verify" })).toMatchObject({ connectionString: "postgres://u:p@h/db", ssl: { rejectUnauthorized: true } });
  });
});

// ---------- MySQL ----------

function fakeMysql(answer: (sql: string, values?: unknown[]) => [unknown, unknown] | Error) {
  const log: string[] = [];
  let destroyed = 0;
  let releasedN = 0;
  const conn: MysqlConnLike = {
    query: async (q) => {
      log.push(q.sql);
      const r = answer(q.sql, q.values);
      if (r instanceof Error) throw r;
      return r as never;
    },
    release: () => void releasedN++,
    destroy: () => void destroyed++,
  };
  const pool = { getConnection: async () => conn, end: vi.fn(async () => undefined) };
  return { adapter: new MysqlAdapter(pool, "shop"), log, counts: () => ({ destroyed, released: releasedN }) };
}

describe("MySQL adapter", () => {
  it("reads in a read-only session and transaction with the server capping rows", async () => {
    const { adapter, log, counts } = fakeMysql((sql) => (sql.startsWith("SELECT * FROM t") ? [[[1], [2], [3]], [{ name: "id", columnType: 3 }]] : [[], undefined]));
    const r = await adapter.run("SELECT * FROM t", { limit: 2, timeoutMs: 4000, write: false });
    expect(log).toEqual([
      "SET SESSION max_execution_time = 4000",
      "SET SESSION sql_select_limit = 3",
      "SET SESSION TRANSACTION READ ONLY",
      "START TRANSACTION READ ONLY",
      "SELECT * FROM t",
      "ROLLBACK",
      "SET SESSION sql_select_limit = DEFAULT",
      "SET SESSION TRANSACTION READ WRITE",
      "SET SESSION max_execution_time = DEFAULT",
    ]);
    expect(r).toMatchObject({ columns: [{ name: "id", type: "int" }], rows: [[1], [2]], truncated: true });
    expect(counts()).toEqual({ destroyed: 0, released: 1 });
  });

  it("reports affected rows for writes, without a read-only transaction", async () => {
    const { adapter, log } = fakeMysql((sql) => (sql.startsWith("DELETE") ? [{ affectedRows: 3 }, undefined] : [[], undefined]));
    const r = await adapter.run("DELETE FROM t WHERE a = 1", { limit: 10, timeoutMs: 1000, write: true });
    expect(log).not.toContain("START TRANSACTION READ ONLY");
    expect(r.affectedRows).toBe(3);
  });

  it("drops a connection that failed instead of pooling it", async () => {
    const { adapter, counts } = fakeMysql((sql) => (sql === "SELECT nope" ? new Error("Unknown column") : [[], undefined]));
    await expect(adapter.run("SELECT nope", { limit: 1, timeoutMs: 1000, write: false })).rejects.toThrow(/Unknown column/);
    expect(counts()).toEqual({ destroyed: 1, released: 0 });
  });

  it("quotes identifiers when browsing", async () => {
    const { adapter, log } = fakeMysql((sql) => (sql.includes("TABLE_ROWS") ? [[[10]], undefined] : sql.startsWith("SELECT COUNT") ? [[[10]], undefined] : [[], []]));
    await adapter.rows({ schema: null, object: "we`ird", offset: 0, limit: 5, sort: "a`b", dir: "asc", timeoutMs: 1000 });
    expect(log).toContain("SELECT * FROM `shop`.`we``ird` ORDER BY `a``b` ASC LIMIT ? OFFSET ?");
  });

  it("builds pool settings that keep big numbers exact and one statement per call", () => {
    expect(mysqlPoolConfig(spec)).toMatchObject({ host: "db.local", port: 3306, supportBigNumbers: true, bigNumberStrings: true, multipleStatements: false });
  });
});

// ---------- MongoDB ----------

function fakeMongo(docs: Record<string, unknown>[]) {
  const calls: { op: string; args: unknown[] }[] = [];
  const cursor = (out: Record<string, unknown>[]) => ({ toArray: async () => out });
  const coll = new Proxy({} as MongoCollectionLike, {
    get: (_t, op: string) =>
      (...args: unknown[]) => {
        calls.push({ op, args });
        if (op === "find") return cursor(docs.slice(0, (args[1] as { limit?: number }).limit ?? docs.length));
        if (op === "aggregate") return cursor(docs);
        if (op === "estimatedDocumentCount" || op === "countDocuments") return Promise.resolve(docs.length);
        if (op === "deleteMany") return Promise.resolve({ deletedCount: 2 });
        return Promise.resolve({});
      },
  });
  const client: MongoClientLike = {
    connect: async () => undefined,
    close: async () => undefined,
    db: () => ({
      databaseName: "shop",
      collection: () => coll,
      listCollections: () => cursor([{ name: "users", type: "collection" }, { name: "system.views" }, { name: "recent", type: "view" }]),
      command: async () => ({ version: "7.0.2" }),
      admin: () => ({ listDatabases: async () => ({ databases: [{ name: "shop" }, { name: "admin" }] }) }),
    }),
  };
  return { adapter: new MongoAdapter(client, BSON.EJSON, "shop"), calls };
}

describe("MongoDB adapter", () => {
  const docs = [
    { _id: new BSON.ObjectId("65a000000000000000000001"), name: "Ada", at: new Date("2026-01-01T00:00:00Z") },
    { _id: new BSON.ObjectId("65a000000000000000000002"), name: "Bo", tags: ["x"] },
    { _id: new BSON.ObjectId("65a000000000000000000003"), name: "Cy" },
  ];

  it("finds with a server time limit and limit + 1, as a grid and as documents", async () => {
    const { adapter, calls } = fakeMongo(docs);
    const r = await adapter.run('{"collection":"users","op":"find","filter":{"name":{"$ne":null}}}', { limit: 2, timeoutMs: 3000, write: false });
    expect(calls[0]).toMatchObject({ op: "find", args: [{ name: { $ne: null } }, { maxTimeMS: 3000, limit: 3 }] });
    expect(r.truncated).toBe(true);
    expect(r.columns.map((c) => c.name)).toEqual(["_id", "name", "at", "tags"]);
    expect(r.rows[0]).toEqual([{ $oid: "65a000000000000000000001" }, "Ada", { $date: "2026-01-01T00:00:00Z" }, null]);
    expect(r.documents).toHaveLength(2);
  });

  it("reads Extended JSON in filters", async () => {
    const { adapter, calls } = fakeMongo(docs);
    await adapter.run('{"collection":"users","op":"find","filter":{"_id":{"$oid":"65a000000000000000000002"}}}', { limit: 5, timeoutMs: 1000, write: false });
    const filter = calls[0]!.args[0] as { _id: unknown };
    expect(filter._id).toBeInstanceOf(BSON.ObjectId);
  });

  it("caps aggregate output with a $limit stage", async () => {
    const { adapter, calls } = fakeMongo(docs);
    await adapter.run('{"collection":"users","op":"aggregate","pipeline":[{"$match":{}}]}', { limit: 10, timeoutMs: 1000, write: false });
    expect(calls[0]!.args[0]).toEqual([{ $match: {} }, { $limit: 11 }]);
  });

  it("refuses writes unless allowed, and runs them when they are", async () => {
    const { adapter, calls } = fakeMongo(docs);
    const del = '{"collection":"users","op":"deleteMany","filter":{"name":"Ada"}}';
    await expect(adapter.run(del, { limit: 10, timeoutMs: 1000, write: false })).rejects.toThrow(/writes/);
    expect(calls).toEqual([]);
    expect((await adapter.run(del, { limit: 10, timeoutMs: 1000, write: true })).affectedRows).toBe(2);
    await expect(adapter.run('{"collection":"users","op":"aggregate","pipeline":[{"$out":"copy"}]}', { limit: 10, timeoutMs: 1000, write: false })).rejects.toThrow(/writes/);
  });

  it("explains a malformed command", async () => {
    const { adapter } = fakeMongo(docs);
    await expect(adapter.run("db.users.find()", { limit: 1, timeoutMs: 1000, write: false })).rejects.toThrow(/Not valid JSON/);
    await expect(adapter.run('{"collection":"users","op":"remove"}', { limit: 1, timeoutMs: 1000, write: false })).rejects.toThrow(/Not a command/);
    await expect(adapter.run('{"collection":"users","op":"deleteMany"}', { limit: 1, timeoutMs: 1000, write: true })).rejects.toThrow(/needs "filter"/);
  });

  it("lists collections without system ones, and infers fields from a sample", async () => {
    const { adapter } = fakeMongo(docs);
    expect((await adapter.objects()).schemas[0]!.objects).toEqual([{ name: "recent", kind: "view" }, { name: "users", kind: "collection" }]);
    const cols = await adapter.columns(null, "users");
    expect(cols.find((c) => c.name === "_id")).toMatchObject({ primaryKey: true, type: "objectId" });
    expect(cols.find((c) => c.name === "at")!.type).toBe("date");
    expect(await adapter.test()).toBe("MongoDB 7.0.2");
  });

  it("builds a URL and auth from fields", () => {
    expect(mongoUrlAndOptions(spec)).toMatchObject({ url: "mongodb://db.local:27017", options: { auth: { username: "app", password: "pw" } } });
    expect(mongoUrlAndOptions({ ...spec, ssl: "require" }).options).toMatchObject({ tls: true, tlsAllowInvalidCertificates: true });
  });
});

// ---------- SQLite (the real engine, in its worker) ----------

function sqliteFile(): string {
  const t = tmpDir();
  const file = join(t.dir, "app.db");
  const db = new DatabaseSync(file);
  db.exec("CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT NOT NULL, big INTEGER, blob BLOB); CREATE VIEW names AS SELECT name FROM users;");
  const ins = db.prepare("INSERT INTO users (name, big, blob) VALUES (?, ?, ?)");
  for (let i = 1; i <= 30; i++) ins.run(`user ${i}`, 9007199254740993n, new Uint8Array([1, 2, 3]));
  db.close();
  cleanups.push(t.cleanup);
  return file;
}

describe("SQLite adapter", () => {
  it("lists tables and views, columns and rows with an exact count", async () => {
    const a = new SqliteAdapter(sqliteFile());
    expect((await a.objects()).schemas[0]!.objects).toEqual([{ name: "names", kind: "view" }, { name: "users", kind: "table" }]);
    expect(await a.columns(null, "users")).toEqual([
      { name: "id", type: "INTEGER", nullable: true, primaryKey: true },
      { name: "name", type: "TEXT", nullable: false, primaryKey: false },
      { name: "big", type: "INTEGER", nullable: true, primaryKey: false },
      { name: "blob", type: "BLOB", nullable: true, primaryKey: false },
    ]);
    const page = await a.rows({ schema: null, object: "users", offset: 10, limit: 5, sort: "id", dir: "desc", timeoutMs: 5000 });
    expect(page.rows.map((r) => r[0])).toEqual([20, 19, 18, 17, 16]);
    expect(page).toMatchObject({ total: 30, totalEstimated: false, truncated: true });
    expect(page.rows[0]![2]).toBe("9007199254740993");
    expect(page.rows[0]![3]).toBe("\\x010203");
    expect(await a.test()).toMatch(/^SQLite \d/);
  });

  it("caps rows and opens the file read-only for reads", async () => {
    const file = sqliteFile();
    const a = new SqliteAdapter(file);
    const r = await a.run("SELECT id FROM users", { limit: 3, timeoutMs: 5000, write: false });
    expect(r).toMatchObject({ rows: [[1], [2], [3]], truncated: true });
    // Even if a write got past the classifier, the engine refuses it.
    await expect(a.run("DELETE FROM users", { limit: 3, timeoutMs: 5000, write: false })).rejects.toThrow(/readonly|read-only/i);
    const after = await a.run("SELECT count(*) AS n FROM users", { limit: 3, timeoutMs: 5000, write: false });
    expect(after.rows).toEqual([[30]]);
  });

  it("runs writes in one transaction: all or nothing", async () => {
    const a = new SqliteAdapter(sqliteFile());
    const ok = await a.run("UPDATE users SET name = 'x' WHERE id <= 2", { limit: 10, timeoutMs: 5000, write: true });
    expect(ok.affectedRows).toBe(2);
    await expect(a.run("DELETE FROM users WHERE id = 1; INSERT INTO nope VALUES (1)", { limit: 10, timeoutMs: 5000, write: true })).rejects.toThrow(/no such table/);
    expect((await a.run("SELECT count(*) FROM users", { limit: 1, timeoutMs: 5000, write: false })).rows).toEqual([[30]]);
  });

  it("stops a query at its timeout", async () => {
    const a = new SqliteAdapter(sqliteFile());
    const slow = "WITH RECURSIVE c(x) AS (SELECT 1 UNION ALL SELECT x + 1 FROM c) SELECT count(*) FROM c";
    const t0 = Date.now();
    await expect(a.run(slow, { limit: 1, timeoutMs: 1000, write: false })).rejects.toThrow(/timed out/);
    expect(Date.now() - t0).toBeLessThan(5000);
  });
});

describe("cell values", () => {
  it("keeps JSON-safe values: bigints and dates as text, binary as a hex preview, long text clipped", () => {
    expect(toCell(12n)).toBe("12");
    expect(toCell(new Date("2026-01-02T03:04:05Z"))).toBe("2026-01-02T03:04:05.000Z");
    expect(toCell(Buffer.alloc(40, 255))).toMatch(/^\\x(ff){32}… \(40 bytes\)$/);
    expect(String(toCell("a".repeat(20_000)))).toMatch(/… \(20000 chars\)$/);
    expect(toCell({ a: [1n, null] })).toEqual({ a: ["1", null] });
    expect(toCell(Number.NaN)).toBe("NaN");
  });
});
