import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { DbObjectTreeSchema, DbConnectionSchema, DbHistoryEntrySchema, DbQueryResponseSchema, DbResultSchema, DbTestResultSchema, VaultSecretSchema } from "@superskill/protocol";
import { z } from "zod";
import { createContainer, type Container } from "../src/daemon/container.js";
import { realDrivers, type DbDrivers } from "../src/databases/drivers.js";
import type { PgQuery } from "../src/databases/adapters/postgres.js";
import { createApp } from "../src/http/app.js";
import { FakeAdapter, body, tmpDir } from "./helpers.js";

const cleanups: Array<() => void | Promise<void>> = [];
afterEach(async () => {
  for (const c of cleanups.splice(0)) await c();
});

const quick = new FakeAdapter(async function* () {
  yield { kind: "result", ok: true, text: "done" };
});

/** A Postgres that remembers how it was opened and answers SELECT version(). */
function fakePgDrivers() {
  const opened: Record<string, unknown>[] = [];
  const drivers: DbDrivers = {
    ...realDrivers,
    postgres: async () => (config) => {
      opened.push(config);
      return {
        connect: async () => ({
          query: async (q: PgQuery) => {
            if (q.text === "SELECT version()") return { rows: [["PostgreSQL 17.2"]], fields: [{ name: "version", dataTypeID: 25 }] };
            if (q.text.startsWith("DECLARE")) throw new Error(`password authentication failed for user "app" (password "${String(config.password)}")`);
            return { rows: [], fields: [] };
          },
          release: () => undefined,
        }),
        end: async () => undefined,
      };
    },
  };
  return { drivers, opened };
}

function setup() {
  const t = tmpDir();
  const home = join(t.dir, "home");
  const pg = fakePgDrivers();
  const container: Container = createContainer({ home, adapters: [quick], adminSecret: null, startSchedules: false, captureLogs: false, dbDrivers: pg.drivers });
  const app = createApp(container.deps, { port: () => 7777, publicUrl: () => "https://hub.tail.ts.net" });
  const as = (user: string) => {
    const { token } = container.deps.devices.create(`${user}'s phone`, user);
    return (method: string, path: string, payload?: unknown) =>
      app.request(path, { method, headers: { Authorization: `Bearer ${token}`, ...(payload === undefined ? {} : { "Content-Type": "application/json" }) }, body: payload === undefined ? undefined : JSON.stringify(payload) });
  };
  // A SQLite database on the "hub", outside the Jarvis folder.
  const file = join(t.dir, "shop.db");
  const db = new DatabaseSync(file);
  db.exec("CREATE TABLE items (id INTEGER PRIMARY KEY, name TEXT); INSERT INTO items (name) VALUES ('a'), ('b'), ('c');");
  db.close();
  cleanups.push(async () => {
    await container.shutdown();
    t.cleanup();
  });
  return { container, home, file, pg, yigit: as("yigit"), efe: as("efe") };
}

const Conn = DbConnectionSchema;
const Query = DbQueryResponseSchema;

describe("database connections over HTTP", () => {
  it("keeps connections apart: another user's id answers 404 everywhere", async () => {
    const { file, yigit, efe } = setup();
    const conn = await body(yigit("POST", "/v1/databases", { name: "Shop", engine: "sqlite", file }), Conn);
    expect((await body(efe("GET", "/v1/databases"), z.array(Conn)))).toEqual([]);
    for (const [method, path, payload] of [
      ["PATCH", `/v1/databases/${conn.id}`, { name: "mine now" }],
      ["DELETE", `/v1/databases/${conn.id}`],
      ["POST", `/v1/databases/${conn.id}/test`],
      ["GET", `/v1/databases/${conn.id}/databases`],
      ["GET", `/v1/databases/${conn.id}/objects`],
      ["GET", `/v1/databases/${conn.id}/columns?object=items`],
      ["GET", `/v1/databases/${conn.id}/rows?object=items`],
      ["POST", `/v1/databases/${conn.id}/query`, { query: "SELECT 1" }],
      ["GET", `/v1/databases/${conn.id}/history`],
      ["DELETE", `/v1/databases/${conn.id}/history`],
    ] as const) {
      expect((await efe(method, path, payload)).status, `${method} ${path}`).toBe(404);
    }
    expect((await yigit("GET", `/v1/databases/${conn.id}/rows?object=items`)).status).toBe(200);
  });

  it("browses and queries a SQLite file, with history", async () => {
    const { file, yigit } = setup();
    const conn = await body(yigit("POST", "/v1/databases", { name: "Shop", engine: "sqlite", file }), Conn);
    expect(await body(yigit("POST", `/v1/databases/${conn.id}/test`), DbTestResultSchema)).toMatchObject({ ok: true });
    const objects = await body(yigit("GET", `/v1/databases/${conn.id}/objects`), DbObjectTreeSchema);
    expect(objects.schemas[0]!.objects).toEqual([{ name: "items", kind: "table" }]);
    const page = await body(yigit("GET", `/v1/databases/${conn.id}/rows?object=items&limit=2&sort=name&dir=desc`), DbResultSchema);
    expect(page).toMatchObject({ rows: [[3, "c"], [2, "b"]], truncated: true, total: 3 });
    // Sorting only by a column the table has: anything else would be SQL from the URL.
    expect((await yigit("GET", `/v1/databases/${conn.id}/rows?object=items&sort=${encodeURIComponent("id; DROP TABLE items")}`)).status).toBe(400);
    const q = await body(yigit("POST", `/v1/databases/${conn.id}/query`, { query: "SELECT name FROM items ORDER BY id", limit: 2 }), Query);
    expect(q).toMatchObject({ kind: "result", write: false, result: { rows: [["a"], ["b"]], truncated: true } });
    const history = await body(yigit("GET", `/v1/databases/${conn.id}/history`), z.array(DbHistoryEntrySchema));
    expect(history[0]).toMatchObject({ query: "SELECT name FROM items ORDER BY id", ok: true, write: false, rows: 2 });
    expect((await yigit("DELETE", `/v1/databases/${conn.id}/history`)).status).toBe(204);
    expect(await body(yigit("GET", `/v1/databases/${conn.id}/history`), z.array(DbHistoryEntrySchema))).toEqual([]);
  });

  it("is read-only by default: writes need the connection's switch, the request's switch and a confirmation", async () => {
    const { file, yigit } = setup();
    const conn = await body(yigit("POST", "/v1/databases", { name: "Shop", engine: "sqlite", file }), Conn);
    expect(conn.allowWrites).toBe(false);
    const del = { query: "DELETE FROM items WHERE id = 1", allowWrites: true };
    const refused = await yigit("POST", `/v1/databases/${conn.id}/query`, del);
    expect(refused.status).toBe(403);
    expect(((await refused.json()) as { code: string }).code).toBe("read_only");

    await body(yigit("PATCH", `/v1/databases/${conn.id}`, { allowWrites: true }), Conn);
    const off = await yigit("POST", `/v1/databases/${conn.id}/query`, { query: del.query });
    expect(off.status).toBe(403);

    const ask = await body(yigit("POST", `/v1/databases/${conn.id}/query`, del), Query);
    expect(ask).toMatchObject({ kind: "confirm", risk: "medium" });
    if (ask.kind !== "confirm") throw new Error("expected a confirmation");
    // The token is for this query only.
    const other = await body(yigit("POST", `/v1/databases/${conn.id}/query`, { query: "DELETE FROM items", allowWrites: true, confirmToken: ask.token }), Query);
    expect(other).toMatchObject({ kind: "confirm", risk: "high" });
    const ran = await body(yigit("POST", `/v1/databases/${conn.id}/query`, { ...del, confirmToken: ask.token }), Query);
    expect(ran).toMatchObject({ kind: "result", write: true, result: { affectedRows: 1 } });
    // And it works once.
    expect(await body(yigit("POST", `/v1/databases/${conn.id}/query`, { ...del, confirmToken: ask.token }), Query)).toMatchObject({ kind: "confirm" });
    const count = await body(yigit("POST", `/v1/databases/${conn.id}/query`, { query: "SELECT count(*) FROM items" }), Query);
    expect(count.kind === "result" && count.result.rows).toEqual([[2]]);
  });

  it("refuses SQLite statements that reach other files, even with writes on", async () => {
    const { file, yigit } = setup();
    const conn = await body(yigit("POST", "/v1/databases", { name: "Shop", engine: "sqlite", file, allowWrites: true }), Conn);
    const r = await yigit("POST", `/v1/databases/${conn.id}/query`, { query: "ATTACH DATABASE 'x.db' AS x", allowWrites: true });
    expect(r.status).toBe(403);
  });

  it("never opens files in the Jarvis folder (the hub's own database) or secrets files", async () => {
    const { home, yigit } = setup();
    expect((await yigit("POST", "/v1/databases", { name: "Hub", engine: "sqlite", file: join(home, "jarvis.db") })).status).toBe(403);
    expect((await yigit("POST", "/v1/databases", { name: "Rel", engine: "sqlite", file: "shop.db" })).status).toBe(400);
    expect((await yigit("POST", "/v1/databases", { name: "None", engine: "sqlite", file: "/nope/missing.db" })).status).toBe(400);
  });

  it("keeps passwords in the vault and never returns them", async () => {
    const { container, pg, yigit, efe } = setup();
    const res = await yigit("POST", "/v1/databases", { name: "Prod", engine: "postgres", host: "db.internal", user: "app", database: "shop", password: "s3cr3t-pw" });
    const raw = await res.text();
    expect(res.status).toBe(201);
    expect(raw).not.toContain("s3cr3t-pw");
    const conn = Conn.parse(JSON.parse(raw));
    expect(conn).toMatchObject({ port: 5432, secretId: expect.any(String), urlRedacted: null });
    // Not in the stored connection either: only the vault has it, encrypted.
    const stored = container.deps.db.all<{ data: string }>("SELECT data FROM db_connections");
    expect(JSON.stringify(stored)).not.toContain("s3cr3t-pw");

    const vault = await yigit("GET", "/v1/vault");
    const vaultText = await vault.text();
    expect(vaultText).not.toContain("s3cr3t-pw");
    expect(z.array(VaultSecretSchema).parse(JSON.parse(vaultText))[0]).toMatchObject({ kind: "password", length: 9, usedBy: [{ id: conn.id, name: "Prod" }] });
    expect(await body(efe("GET", "/v1/vault"), z.array(VaultSecretSchema))).toEqual([]);

    // The driver gets it; the response does not.
    expect(await body(yigit("POST", `/v1/databases/${conn.id}/test`), DbTestResultSchema)).toMatchObject({ ok: true, serverVersion: "PostgreSQL 17.2" });
    expect(pg.opened.at(-1)).toMatchObject({ host: "db.internal", user: "app", password: "s3cr3t-pw", database: "shop" });
    // A driver error that echoes the password has it masked.
    const failed = await yigit("POST", `/v1/databases/${conn.id}/query`, { query: "SELECT 1" });
    const failedText = await failed.text();
    expect(failed.status).toBe(422);
    expect(failedText).not.toContain("s3cr3t-pw");
    expect(failedText).toContain("•••");

    // A secret in use can't be deleted on its own; deleting the connection takes its own secret.
    expect((await yigit("DELETE", `/v1/vault/${conn.secretId}`)).status).toBe(409);
    expect((await yigit("DELETE", `/v1/databases/${conn.id}`)).status).toBe(204);
    expect(await body(yigit("GET", "/v1/vault"), z.array(VaultSecretSchema))).toEqual([]);
  });

  it("keeps a connection string in the vault and shows it masked", async () => {
    const { pg, yigit } = setup();
    const conn = await body(yigit("POST", "/v1/databases", { name: "Neon", engine: "postgres", url: "postgres://app:p%40ss@ep-1.neon.tech:6543/main?sslmode=require", ssl: "require" }), Conn);
    expect(conn).toMatchObject({ urlRedacted: "postgres://app:•••@ep-1.neon.tech:6543/main?sslmode=require", host: "ep-1.neon.tech", port: 6543, user: "app", database: "main" });
    await yigit("POST", `/v1/databases/${conn.id}/test`);
    expect(pg.opened.at(-1)).toMatchObject({ connectionString: "postgres://app:p%40ss@ep-1.neon.tech:6543/main?sslmode=require" });
    expect((await yigit("POST", "/v1/databases", { name: "Wrong", engine: "mysql", url: "postgres://x@y/z" })).status).toBe(400);
  });

  it("uses a secret already in the vault, but only your own", async () => {
    const { yigit, efe } = setup();
    const secret = await body(yigit("POST", "/v1/vault", { name: "shared pw", kind: "password", value: "pw-123" }), VaultSecretSchema);
    expect((await efe("POST", "/v1/databases", { name: "Steal", engine: "postgres", host: "h", secretId: secret.id })).status).toBe(422);
    const conn = await body(yigit("POST", "/v1/databases", { name: "Mine", engine: "postgres", host: "h", secretId: secret.id }), Conn);
    expect(conn.secretId).toBe(secret.id);
    // Not made for the connection, so deleting the connection leaves it.
    await yigit("DELETE", `/v1/databases/${conn.id}`);
    expect((await body(yigit("GET", "/v1/vault"), z.array(VaultSecretSchema))).map((s) => s.id)).toEqual([secret.id]);
  });

  it("tests settings before they are saved, keeping nothing", async () => {
    const { file, yigit } = setup();
    expect(await body(yigit("POST", "/v1/databases/test", { name: "Try", engine: "sqlite", file }), DbTestResultSchema)).toMatchObject({ ok: true });
    expect(await body(yigit("POST", "/v1/databases/test", { name: "Try", engine: "postgres", host: "h", password: "x" }), DbTestResultSchema)).toMatchObject({ ok: true, serverVersion: "PostgreSQL 17.2" });
    expect(await body(yigit("GET", "/v1/databases"), z.array(Conn))).toEqual([]);
    expect(await body(yigit("GET", "/v1/vault"), z.array(VaultSecretSchema))).toEqual([]);
  });

  it("needs a device token", async () => {
    const { container } = setup();
    const app = createApp(container.deps, { port: () => 7777, publicUrl: () => "https://hub" });
    expect((await app.request("/v1/databases")).status).toBe(401);
    expect((await app.request("/v1/vault")).status).toBe(401);
  });
});

describe("vault over HTTP", () => {
  it("reveals a value only to its owner, never caches it, and gives TOTP codes without the key", async () => {
    const { yigit, efe } = setup();
    const created = await yigit("POST", "/v1/vault", { name: "GitHub", kind: "login", value: "gh-pass", url: "https://github.com", username: "yigit", totp: "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ" });
    const createdText = await created.text();
    expect(created.status).toBe(201);
    expect(createdText).not.toContain("gh-pass");
    expect(createdText).not.toContain("GEZDGNBV");
    const s = VaultSecretSchema.parse(JSON.parse(createdText));
    expect((await efe("POST", `/v1/vault/${s.id}/reveal`, { why: "show" })).status).toBe(404);
    expect((await efe("GET", `/v1/vault/${s.id}/totp`)).status).toBe(404);
    expect((await yigit("POST", `/v1/vault/${s.id}/reveal`, {})).status).toBe(422);
    const shown = await yigit("POST", `/v1/vault/${s.id}/reveal`, { why: "copy" });
    expect(shown.headers.get("cache-control")).toBe("no-store");
    expect(await shown.json()).toEqual({ value: "gh-pass", notes: null });
    const code = (await (await yigit("GET", `/v1/vault/${s.id}/totp`)).json()) as { code: string; expiresIn: number; period: number };
    expect(code.code).toMatch(/^\d{6}$/);
    expect(code.period).toBe(30);
  });
});
