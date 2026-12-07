import { createHash, randomBytes } from "node:crypto";
import { realpathSync, statSync } from "node:fs";
import { isAbsolute } from "node:path";
import {
  DB_TIMEOUT_DEFAULT_MS,
  type DbColumn,
  type DbConnection,
  type DbDatabaseList,
  type DbEngine,
  type DbHistoryEntry,
  type DbObjectTree,
  type DbQueryResponse,
  type DbResult,
  type DbRowsQuery,
  type DbSslMode,
  type DbTestResult,
  type DiscoveredDbConnection,
  type ImportDbConnectionsResponse,
  type PatchDbConnectionRequest,
  type SaveDbConnectionRequest,
} from "@superskill/protocol";
import type { JarvisDb } from "../db/database.js";
import { badRequest, errorMessage, notFound, ProblemCode, ServiceError } from "../errors.js";
import { isInside, isSecretPath } from "../security/risk/index.js";
import { isoAt, systemClock, type Clock } from "../util/clock.js";
import { newId as defaultNewId, type IdGenerator } from "../util/id.js";
import type { ConnectionSpec, DbAdapter } from "./adapters/types.js";
import { classifyMongo, classifySql, type QueryVerdict } from "./classify.js";
import { createAdapter, realDrivers, type DbDrivers } from "./drivers.js";
import type { Vault } from "../vault/vault.js";
import { parseMongoCommand } from "./adapters/mongodb.js";
import { scanProject, type FoundConnection } from "./discover.js";

/** What is kept per connection (no secret: that is in the vault). */
interface Stored {
  name: string;
  engine: DbEngine;
  host: string | null;
  port: number | null;
  user: string | null;
  database: string | null;
  file: string | null;
  ssl: DbSslMode;
  urlRedacted: string | null;
  secretId: string | null;
  /** The secret was made for this connection and goes when it does. */
  ownSecret: boolean;
  allowWrites: boolean;
  color: string | null;
}
interface Row {
  id: string;
  user_id: string;
  data: string;
  created_at: string;
  updated_at: string;
}

/** Idle connections close after this. */
const IDLE_MS = 5 * 60_000;
const SWEEP_MS = 60_000;
/** A write's confirmation is good for this long, once. */
const CONFIRM_TTL_MS = 5 * 60_000;
const HISTORY_KEEP = 200;
/** Queries one user may have running at once across their connections. */
const MAX_RUNNING_PER_USER = 4;
const HISTORY_ERROR_CHARS = 500;

const URL_SCHEMES: Record<Exclude<DbEngine, "sqlite">, RegExp> = {
  postgres: /^postgres(ql)?:\/\//i,
  mysql: /^(mysql|mariadb):\/\//i,
  mongodb: /^mongodb(\+srv)?:\/\//i,
};
const DEFAULT_PORT: Record<Exclude<DbEngine, "sqlite">, number> = { postgres: 5432, mysql: 3306, mongodb: 27017 };

/** The connection string with its password (and any password= option) masked. */
export function redactUrl(url: string): string {
  return url.replace(/^([a-z0-9+.-]+:\/\/[^:@/]*):[^@/]*@/i, "$1:•••@").replace(/([?&](password|pass|pwd|sslpassword)=)[^&]*/gi, "$1•••");
}

/** Host, port, user and database from a connection string, for display. */
export function describeUrl(url: string): { host: string | null; port: number | null; user: string | null; database: string | null } {
  const m = /^[a-z0-9+.-]+:\/\/(?:([^:@/]*)(?::[^@/]*)?@)?([^/?]*)(?:\/([^?]*))?/i.exec(url);
  if (!m) return { host: null, port: null, user: null, database: null };
  const hosts = m[2] ?? "";
  const first = hosts.split(",")[0] ?? "";
  const hp = /^\[?([^\]]*?)\]?(?::(\d+))?$/.exec(first);
  const dec = (s: string | undefined) => {
    if (!s) return null;
    try {
      return decodeURIComponent(s);
    } catch {
      return s;
    }
  };
  return { host: hp?.[1] || null, port: hp?.[2] ? Number(hp[2]) : null, user: dec(m[1]), database: dec(m[3]) };
}

export interface DatabaseServiceDeps {
  db: JarvisDb;
  vault: Vault;
  /** The Jarvis home: SQLite files inside it (the hub's own database, keys) never open. */
  jarvisHome: string;
  drivers?: DbDrivers;
  /** The projects this user may use (local ones are scanned for connections). */
  projects?: (userId: string) => { id: string; name: string; path: string; host?: string | undefined }[];
  clock?: Clock;
  newId?: IdGenerator;
}

interface Pooled {
  adapter: Promise<DbAdapter>;
  lastUsed: number;
}

/**
 * Each user's database connections: saved settings (secrets in the vault), one pooled adapter
 * per connection and database (closed when idle, changed or deleted), and the query path:
 * classify, refuse what isn't allowed, ask once for writes, run with a timeout and a row cap,
 * and keep a history.
 */
export class DatabaseService {
  private readonly pools = new Map<string, Pooled>();
  private readonly confirmations = new Map<string, { userId: string; connId: string; digest: string; expires: number }>();
  private readonly running = new Map<string, number>();
  private readonly clock: Clock;
  private readonly newId: IdGenerator;
  private readonly drivers: DbDrivers;
  private sweeper: ReturnType<typeof setInterval> | null = null;

  constructor(private readonly deps: DatabaseServiceDeps) {
    this.clock = deps.clock ?? systemClock;
    this.newId = deps.newId ?? defaultNewId;
    this.drivers = deps.drivers ?? realDrivers;
  }

  start(): void {
    this.sweeper ??= setInterval(() => void this.sweep(), SWEEP_MS);
    this.sweeper.unref?.();
  }

  // ---------- connections ----------

  private row(userId: string, id: string): Row {
    const row = this.deps.db.one<Row>("SELECT * FROM db_connections WHERE id = ? AND user_id = ?", id, userId);
    if (!row) throw notFound(`Connection ${id}`);
    return row;
  }

  private toWire(row: Row): DbConnection {
    const s = JSON.parse(row.data) as Stored;
    return {
      id: row.id,
      name: s.name,
      engine: s.engine,
      host: s.host,
      port: s.port,
      user: s.user,
      database: s.database,
      file: s.file,
      ssl: s.ssl,
      urlRedacted: s.urlRedacted,
      secretId: s.secretId,
      allowWrites: s.allowWrites,
      color: s.color,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  list(userId: string): DbConnection[] {
    return this.deps.db.all<Row>("SELECT * FROM db_connections WHERE user_id = ? ORDER BY created_at, id", userId).map((r) => this.toWire(r));
  }

  get(userId: string, id: string): DbConnection {
    return this.toWire(this.row(userId, id));
  }

  /** Connections of this user using a vault secret (for the vault's list and delete guard). */
  usedBy(userId: string, secretId: string): { id: string; name: string }[] {
    return this.deps.db
      .all<Row>("SELECT * FROM db_connections WHERE user_id = ? ORDER BY created_at", userId)
      .map((r) => ({ id: r.id, s: JSON.parse(r.data) as Stored }))
      .filter((x) => x.s.secretId === secretId)
      .map((x) => ({ id: x.id, name: x.s.name }));
  }

  /** A SQLite file that may be opened: absolute, a real file, outside the Jarvis home, not a secrets file. */
  checkSqliteFile(file: string): string {
    if (!isAbsolute(file)) throw badRequest("Give the SQLite file's full path on the hub (starting with /).");
    let real: string;
    try {
      real = realpathSync(file);
      if (!statSync(real).isFile()) throw new Error("not a file");
    } catch {
      throw badRequest(`No SQLite file at ${file} on the hub.`);
    }
    let home = this.deps.jarvisHome;
    try {
      home = realpathSync(home);
    } catch {
      // No home yet: compare as given.
    }
    if (isInside(home, real)) throw new ServiceError(403, ProblemCode.forbidden, "Not allowed", "Files in the Jarvis folder (its own database and keys) can't be opened here.");
    if (isSecretPath(real)) throw new ServiceError(403, ProblemCode.forbidden, "Not allowed", "That looks like a secrets file, so it can't be opened here.");
    return real;
  }

  /** Settings from a request, the secret not yet saved. */
  private settle(engine: DbEngine, req: Partial<SaveDbConnectionRequest>, prev: Stored | null, linkedUrl: string | null = null): Omit<Stored, "secretId" | "ownSecret"> & { url: string | null } {
    const pick = <K extends keyof Stored>(k: K, v: Stored[K] | undefined): Stored[K] | null => (v !== undefined ? v : prev ? prev[k] : null);
    const blank = (v: string | undefined) => (v === undefined ? undefined : v.trim() || null);
    if (engine === "sqlite") {
      const file = req.file !== undefined ? this.checkSqliteFile(req.file) : prev?.file;
      if (!file) throw badRequest("A SQLite connection needs the file's path.");
      return { name: req.name ?? prev!.name, engine, host: null, port: null, user: null, database: null, file, ssl: "off", urlRedacted: null, url: null, allowWrites: req.allowWrites ?? prev?.allowWrites ?? false, color: pick("color", blank(req.color) as string | null | undefined) };
    }
    const url = req.url?.trim() || null;
    if (url && !URL_SCHEMES[engine].test(url)) throw badRequest(`That isn't a ${engine} connection string (it should start with ${engine === "postgres" ? "postgres://" : engine === "mysql" ? "mysql://" : "mongodb:// or mongodb+srv://"}).`);
    if (linkedUrl && !URL_SCHEMES[engine].test(linkedUrl)) throw badRequest(`That vault secret isn't a ${engine} connection string.`);
    const shown = url ?? linkedUrl;
    const fromUrl = shown ? describeUrl(shown) : null;
    const urlMode = shown !== null || (req.host === undefined && prev?.urlRedacted != null);
    const host = fromUrl ? fromUrl.host : (pick("host", blank(req.host) as string | null | undefined) as string | null);
    if (!urlMode && !host) throw badRequest("Give a host, or a connection string.");
    return {
      name: req.name ?? prev!.name,
      engine,
      host,
      port: fromUrl ? fromUrl.port : ((pick("port", req.port) as number | null) ?? (urlMode ? null : DEFAULT_PORT[engine])),
      user: fromUrl ? fromUrl.user : (pick("user", blank(req.user) as string | null | undefined) as string | null),
      database: blank(req.database) !== undefined ? (blank(req.database) as string | null) : fromUrl?.database || (prev?.database ?? null),
      file: null,
      ssl: req.ssl ?? prev?.ssl ?? "off",
      urlRedacted: shown ? redactUrl(shown) : urlMode ? (prev?.urlRedacted ?? null) : null,
      url,
      allowWrites: req.allowWrites ?? prev?.allowWrites ?? false,
      color: pick("color", blank(req.color) as string | null | undefined) as string | null,
    };
  }

  /** A vault secret picked for a connection: its connection string when it is one, else null. */
  private linkedUrl(userId: string, id: string | null | undefined): string | null {
    if (!id) return null;
    if (!this.deps.vault.has(userId, id)) throw new ServiceError(422, ProblemCode.validation, "Unknown secret", `No secret ${id} in your vault.`);
    return this.deps.vault.get(userId, id).kind === "connection-string" ? this.deps.vault.reveal(userId, id) : null;
  }

  /** Everything written down in this user's local projects, each with the request that saves it. */
  private found(userId: string): { wire: DiscoveredDbConnection; req: SaveDbConnectionRequest }[] {
    const saved = this.list(userId);
    const key = (c: { engine: DbEngine; host: string | null; port: number | null; user: string | null; database: string | null; file: string | null }) =>
      c.engine === "sqlite" ? `sqlite|${c.file}` : `${c.engine}|${(c.host ?? "").toLowerCase().replace(/^127\.0\.0\.1$|^::1$/, "localhost")}|${c.port ?? DEFAULT_PORT[c.engine]}|${c.user ?? ""}|${c.database ?? ""}`;
    const savedKeys = new Set(saved.map(key));
    const out: { wire: DiscoveredDbConnection; req: SaveDbConnectionRequest }[] = [];
    const seen = new Set<string>();
    for (const p of this.deps.projects?.(userId) ?? []) {
      if (p.host) continue; // over SSH: not scanned
      let found: FoundConnection[];
      try {
        found = scanProject(p.path);
      } catch {
        continue;
      }
      for (const f of found) {
        const where = f.url ? describeUrl(f.url) : f;
        let file = f.file;
        if (f.engine === "sqlite") {
          try {
            file = this.checkSqliteFile(f.file!);
          } catch {
            continue; // the hub's own files, secrets
          }
        }
        const shape = { engine: f.engine, host: where.host, port: where.port, user: where.user, database: where.database, file };
        const k = key(shape);
        if (seen.has(k)) continue;
        seen.add(k);
        const label = f.engine === "sqlite" ? f.key.replace(/\.(db|sqlite3?|db3)$/i, "") : (where.database ?? f.engine);
        const name = `${p.name} ${label}`.slice(0, 80);
        const req: SaveDbConnectionRequest = f.url
          ? { name, engine: f.engine, url: f.url }
          : f.engine === "sqlite"
            ? { name, engine: "sqlite", file: file! }
            : { name, engine: f.engine, ...(f.host ? { host: f.host } : {}), ...(f.port ? { port: f.port } : {}), ...(f.user ? { user: f.user } : {}), ...(f.database ? { database: f.database } : {}), ...(f.password ? { password: f.password } : {}) };
        out.push({
          req,
          wire: {
            id: createHash("sha256").update(`${userId}\0${p.id}\0${f.rel}\0${f.key}`).digest("hex").slice(0, 24),
            name,
            ...shape,
            urlRedacted: f.url ? redactUrl(f.url) : null,
            hasPassword: !!f.password || (!!f.url && /^[a-z0-9+.-]+:\/\/[^:@/]*:[^@/]+@/i.test(f.url)),
            project: { id: p.id, name: p.name },
            source: f.engine === "sqlite" ? f.rel : `${f.rel} · ${f.key}`,
            added: savedKeys.has(k),
          },
        });
      }
    }
    return out;
  }

  discover(userId: string): DiscoveredDbConnection[] {
    return this.found(userId).map((f) => f.wire);
  }

  /** Saves the picked ones, reading their passwords again from the project files here. */
  importDiscovered(userId: string, ids: string[]): ImportDbConnectionsResponse {
    const byId = new Map(this.found(userId).map((f) => [f.wire.id, f]));
    const res: ImportDbConnectionsResponse = { imported: [], failed: [] };
    for (const id of new Set(ids)) {
      const f = byId.get(id);
      if (!f) res.failed.push({ id, error: "Not found in your projects any more" });
      else if (f.wire.added) res.failed.push({ id, error: "Already saved" });
      else {
        try {
          res.imported.push(this.create(userId, f.req));
        } catch (e) {
          res.failed.push({ id, error: errorMessage(e) });
        }
      }
    }
    return res;
  }

  create(userId: string, req: SaveDbConnectionRequest): DbConnection {
    const s = this.settle(req.engine, req, null, req.url ? null : this.linkedUrl(userId, req.secretId));
    const id = this.newId("db");
    const at = isoAt(this.clock.now());
    return this.deps.db.tx(() => {
      let secretId = req.secretId ?? null;
      let ownSecret = false;
      if (!secretId && (s.url || req.password)) {
        secretId = this.deps.vault.create(userId, s.url ? { name: `${s.name} connection string`, kind: "connection-string", value: s.url } : { name: `${s.name} password`, kind: "password", value: req.password! }).id;
        ownSecret = true;
      }
      const { url: _url, ...rest } = s;
      const stored: Stored = { ...rest, secretId, ownSecret };
      this.deps.db.run("INSERT INTO db_connections (id, user_id, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?)", id, userId, JSON.stringify(stored), at, at);
      return this.get(userId, id);
    });
  }

  update(userId: string, id: string, req: PatchDbConnectionRequest): DbConnection {
    const row = this.row(userId, id);
    const prev = JSON.parse(row.data) as Stored;
    const engine = req.engine ?? prev.engine;
    const linked = req.url ? null : this.linkedUrl(userId, req.secretId);
    const s = this.settle(engine, { ...req, secretId: undefined, name: req.name ?? prev.name }, engine === prev.engine ? prev : { ...prev, host: null, port: null, urlRedacted: null, file: null }, linked);
    const at = isoAt(this.clock.now());
    const out = this.deps.db.tx(() => {
      let secretId = prev.secretId;
      let ownSecret = prev.ownSecret;
      const drop = () => {
        if (secretId && ownSecret) this.deps.vault.delete(userId, secretId, true);
        secretId = null;
        ownSecret = false;
      };
      if (req.secretId !== undefined || req.clearSecret) {
        drop();
        secretId = req.secretId ?? null;
      } else if (prev.urlRedacted !== null && s.urlRedacted === null && !req.password) {
        // From a connection string to host and port: the old string is no password.
        drop();
      }
      const value = s.url ?? req.password;
      if (value !== undefined && value !== null && value !== "") {
        const kind = s.url ? ("connection-string" as const) : ("password" as const);
        if (secretId && ownSecret) this.deps.vault.update(userId, secretId, { value, kind });
        else {
          secretId = this.deps.vault.create(userId, { name: `${s.name} ${s.url ? "connection string" : "password"}`, kind, value }).id;
          ownSecret = true;
        }
      }
      const { url: _url, ...rest } = s;
      const stored: Stored = { ...rest, secretId, ownSecret };
      this.deps.db.run("UPDATE db_connections SET data = ?, updated_at = ? WHERE id = ? AND user_id = ?", JSON.stringify(stored), at, id, userId);
      return this.get(userId, id);
    });
    void this.evict(userId, id);
    return out;
  }

  delete(userId: string, id: string): void {
    const row = this.row(userId, id);
    const s = JSON.parse(row.data) as Stored;
    this.deps.db.tx(() => {
      this.deps.db.run("DELETE FROM db_connections WHERE id = ? AND user_id = ?", id, userId);
      this.deps.db.run("DELETE FROM db_history WHERE connection_id = ? AND user_id = ?", id, userId);
      if (s.secretId && s.ownSecret && this.usedBy(userId, s.secretId).length === 0) this.deps.vault.delete(userId, s.secretId, true);
    });
    void this.evict(userId, id);
  }

  // ---------- adapters ----------

  private spec(userId: string, s: Stored, database: string | null): ConnectionSpec {
    const secret = s.secretId ? this.deps.vault.reveal(userId, s.secretId) : null;
    const urlMode = s.urlRedacted !== null;
    return {
      host: s.host,
      port: s.port,
      user: s.user,
      password: urlMode ? null : secret,
      database: database ?? s.database,
      file: s.engine === "sqlite" ? this.checkSqliteFile(s.file ?? "") : null,
      ssl: s.ssl,
      url: urlMode ? secret : null,
    };
  }

  private async adapter(userId: string, id: string, database?: string | null): Promise<{ adapter: DbAdapter; stored: Stored; secrets: string[] }> {
    const row = this.row(userId, id);
    const stored = JSON.parse(row.data) as Stored;
    const db = database?.trim() || null;
    const spec = this.spec(userId, stored, db);
    const key = `${userId}\u0000${id}\u0000${row.updated_at}\u0000${db ?? ""}`;
    let pooled = this.pools.get(key);
    if (!pooled) {
      pooled = { adapter: createAdapter(stored.engine, spec, this.drivers), lastUsed: this.clock.now() };
      this.pools.set(key, pooled);
      pooled.adapter.catch(() => this.pools.delete(key));
    }
    pooled.lastUsed = this.clock.now();
    return { adapter: await pooled.adapter, stored, secrets: [spec.password, spec.url].filter((x): x is string => !!x) };
  }

  /** Drops a connection's open pools (its secret changed); the next call opens new ones. */
  reconnect(userId: string, id: string): void {
    void this.evict(userId, id);
  }

  private async evict(userId: string, id: string): Promise<void> {
    const prefix = `${userId}\u0000${id}\u0000`;
    await Promise.allSettled([...this.pools].filter(([k]) => k.startsWith(prefix)).map(([k, p]) => (this.pools.delete(k), p.adapter.then((a) => a.close()))));
  }

  private async sweep(): Promise<void> {
    const now = this.clock.now();
    for (const [k, p] of [...this.pools]) {
      if (now - p.lastUsed > IDLE_MS) {
        this.pools.delete(k);
        void p.adapter.then((a) => a.close()).catch(() => undefined);
      }
    }
    for (const [t, c] of [...this.confirmations]) if (c.expires < now) this.confirmations.delete(t);
  }

  async shutdown(): Promise<void> {
    if (this.sweeper) clearInterval(this.sweeper);
    this.sweeper = null;
    const all = [...this.pools.values()];
    this.pools.clear();
    await Promise.allSettled(all.map((p) => p.adapter.then((a) => a.close())));
  }

  /** A driver's error as a problem, with any secret it might echo masked. */
  private fail(e: unknown, secrets: string[]): ServiceError {
    if (e instanceof ServiceError) return e;
    let msg = errorMessage(e) || "The database refused the request";
    for (const s of secrets) if (s.length >= 3) msg = msg.split(s).join("•••");
    return new ServiceError(422, ProblemCode.databaseError, "Database error", msg);
  }

  private async use<T>(userId: string, id: string, database: string | null | undefined, fn: (a: DbAdapter, s: Stored) => Promise<T>): Promise<T> {
    let secrets: string[] = [];
    try {
      const { adapter, stored, secrets: sec } = await this.adapter(userId, id, database);
      secrets = sec;
      return await fn(adapter, stored);
    } catch (e) {
      throw this.fail(e, secrets);
    }
  }

  // ---------- browsing ----------

  private async probe(adapter: DbAdapter): Promise<DbTestResult> {
    const start = performance.now();
    try {
      const serverVersion = await adapter.test();
      return { ok: true, serverVersion, latencyMs: Math.round(performance.now() - start) };
    } catch (e) {
      return { ok: false, serverVersion: null, latencyMs: Math.round(performance.now() - start), error: errorMessage(e) };
    }
  }

  async test(userId: string, id: string): Promise<DbTestResult> {
    this.row(userId, id);
    let secrets: string[] = [];
    try {
      const { adapter, secrets: sec } = await this.adapter(userId, id);
      secrets = sec;
      const r = await this.probe(adapter);
      if (!r.ok) void this.evict(userId, id);
      return r.error ? { ...r, error: this.fail(new Error(r.error), secrets).message } : r;
    } catch (e) {
      return { ok: false, serverVersion: null, latencyMs: 0, error: this.fail(e, secrets).message };
    }
  }

  /** Tries settings before they are saved; nothing is kept. */
  async testDraft(userId: string, req: SaveDbConnectionRequest): Promise<DbTestResult> {
    const linked = req.url || req.engine === "sqlite" ? null : this.linkedUrl(userId, req.secretId);
    const s = this.settle(req.engine, req, null, linked);
    const url = s.url ?? linked;
    const password = url ? null : (req.password ?? (req.secretId ? this.deps.vault.reveal(userId, req.secretId) : null));
    const spec: ConnectionSpec = { host: s.host, port: s.port, user: s.user, password, database: s.database, file: s.file, ssl: s.ssl, url };
    const secrets = [spec.password, spec.url].filter((x): x is string => !!x);
    let adapter: DbAdapter | null = null;
    try {
      adapter = await createAdapter(req.engine, spec, this.drivers);
      const r = await this.probe(adapter);
      return r.error ? { ...r, error: this.fail(new Error(r.error), secrets).message } : r;
    } catch (e) {
      return { ok: false, serverVersion: null, latencyMs: 0, error: this.fail(e, secrets).message };
    } finally {
      await adapter?.close().catch(() => undefined);
    }
  }

  databases(userId: string, id: string): Promise<DbDatabaseList> {
    return this.use(userId, id, null, (a) => a.databases());
  }

  objects(userId: string, id: string, database?: string): Promise<DbObjectTree> {
    return this.use(userId, id, database, (a) => a.objects());
  }

  columns(userId: string, id: string, q: { database?: string; schema?: string; object: string }): Promise<DbColumn[]> {
    return this.use(userId, id, q.database, (a) => a.columns(q.schema ?? null, q.object));
  }

  rows(userId: string, id: string, q: DbRowsQuery): Promise<DbResult> {
    return this.use(userId, id, q.database, async (a) => {
      let sort: string | null = null;
      if (q.sort) {
        const cols = await a.columns(q.schema ?? null, q.object);
        // Sorting by a name the table doesn't have would be SQL from the request: only known columns.
        if (!cols.some((c) => c.name === q.sort)) throw badRequest(`No column "${q.sort}" in ${q.object}.`);
        sort = q.sort;
      }
      return a.rows({ schema: q.schema ?? null, object: q.object, offset: q.offset, limit: q.limit, sort, dir: q.dir, timeoutMs: DB_TIMEOUT_DEFAULT_MS });
    });
  }

  // ---------- queries ----------

  /** What a query would do, by the connection's engine. */
  verdict(engine: DbEngine, query: string): QueryVerdict {
    if (engine !== "mongodb") return classifySql(query, engine);
    // Parsing needs the driver's EJSON only for values; the shape is plain JSON.
    const plain: { parse: (t: string) => unknown; serialize: (v: unknown) => unknown } = { parse: (t) => JSON.parse(t), serialize: (v) => v };
    try {
      return classifyMongo(parseMongoCommand(query, plain));
    } catch (e) {
      // Extended JSON the plain parser can't read still names its op.
      if (e instanceof ServiceError && !/Not valid JSON/.test(e.message)) throw e;
      const op = /"op"\s*:\s*"(\w+)"/.exec(query)?.[1];
      const collection = /"collection"\s*:\s*"([^"]+)"/.exec(query)?.[1] ?? "?";
      if (!op) throw e;
      return classifyMongo({ collection, op: op as never, filter: /"filter"\s*:\s*\{\s*\}/.test(query) ? {} : { x: 1 }, pipeline: /"\$(out|merge)"/.test(query) ? [{ $out: "x" }] : [] });
    }
  }

  private digest(id: string, query: string, database: string | null): string {
    return createHash("sha256").update(`${id}\u0000${database ?? ""}\u0000${query}`).digest("hex");
  }

  async query(userId: string, id: string, req: { query: string; database?: string; allowWrites: boolean; confirmToken?: string; limit: number; timeoutMs: number }): Promise<DbQueryResponse> {
    const conn = this.get(userId, id);
    const v = this.verdict(conn.engine, req.query);
    if (v.forbidden) throw new ServiceError(403, ProblemCode.forbidden, "Not allowed", v.forbidden);
    const database = req.database?.trim() || null;
    if (v.write) {
      if (!conn.allowWrites) throw new ServiceError(403, ProblemCode.readOnly, "Read-only connection", `${v.reason}. This connection is read-only: allow writes in its settings first.`);
      if (!req.allowWrites) throw new ServiceError(403, ProblemCode.readOnly, "Writes are off", `${v.reason}. Turn on writes for this query to run it.`);
      const digest = this.digest(id, req.query, database);
      const held = req.confirmToken ? this.confirmations.get(req.confirmToken) : undefined;
      if (!held || held.userId !== userId || held.connId !== id || held.digest !== digest || held.expires < this.clock.now()) {
        const token = randomBytes(18).toString("base64url");
        const expires = this.clock.now() + CONFIRM_TTL_MS;
        this.confirmations.set(token, { userId, connId: id, digest, expires });
        return { kind: "confirm", risk: v.risk, summary: v.summary, reason: v.reason, token, expiresAt: isoAt(expires) };
      }
      // One yes, one run.
      this.confirmations.delete(req.confirmToken!);
    }
    const busy = this.running.get(userId) ?? 0;
    if (busy >= MAX_RUNNING_PER_USER) throw new ServiceError(429, ProblemCode.rateLimited, "Too many queries", `You already have ${busy} queries running; wait for one to finish.`);
    this.running.set(userId, busy + 1);
    const at = isoAt(this.clock.now());
    try {
      const result = await this.use(userId, id, database, (a) => a.run(req.query, { limit: req.limit, timeoutMs: req.timeoutMs, write: v.write }));
      this.remember(userId, id, { query: req.query, database, at, ok: true, write: v.write, rows: result.affectedRows ?? result.rows.length, durationMs: result.durationMs, error: null });
      return { kind: "result", write: v.write, result };
    } catch (e) {
      this.remember(userId, id, { query: req.query, database, at, ok: false, write: v.write, rows: null, durationMs: null, error: errorMessage(e).slice(0, HISTORY_ERROR_CHARS) });
      throw e;
    } finally {
      const n = (this.running.get(userId) ?? 1) - 1;
      if (n <= 0) this.running.delete(userId);
      else this.running.set(userId, n);
    }
  }

  // ---------- history ----------

  private remember(userId: string, connId: string, e: Omit<DbHistoryEntry, "id">): void {
    this.deps.db.tx(() => {
      this.deps.db.run(
        "INSERT INTO db_history (user_id, connection_id, query, database, at, ok, write, rows, duration_ms, error) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        userId, connId, e.query, e.database, e.at, e.ok ? 1 : 0, e.write ? 1 : 0, e.rows, e.durationMs, e.error,
      );
      this.deps.db.run(
        "DELETE FROM db_history WHERE user_id = ? AND connection_id = ? AND id NOT IN (SELECT id FROM db_history WHERE user_id = ? AND connection_id = ? ORDER BY id DESC LIMIT ?)",
        userId, connId, userId, connId, HISTORY_KEEP,
      );
    });
  }

  history(userId: string, id: string): DbHistoryEntry[] {
    this.row(userId, id);
    return this.deps.db
      .all<{ id: number; query: string; database: string | null; at: string; ok: number; write: number; rows: number | null; duration_ms: number | null; error: string | null }>(
        "SELECT * FROM db_history WHERE user_id = ? AND connection_id = ? ORDER BY id DESC",
        userId,
        id,
      )
      .map((r) => ({ id: r.id, query: r.query, database: r.database, at: r.at, ok: !!r.ok, write: !!r.write, rows: r.rows, durationMs: r.duration_ms, error: r.error }));
  }

  clearHistory(userId: string, id: string): void {
    this.row(userId, id);
    this.deps.db.run("DELETE FROM db_history WHERE user_id = ? AND connection_id = ?", userId, id);
  }
}
