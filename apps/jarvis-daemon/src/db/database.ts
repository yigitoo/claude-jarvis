import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { chmodSync } from "node:fs";
import { PRIVATE_FILE_MODE } from "../constants.js";
import { ensureDir } from "../util/fs.js";
import { dirname } from "node:path";

/** The two people this hub serves. Ids are stable: records and devices point at them. */
export const SEED_USERS: readonly { id: string; name: string }[] = [
  { id: "yigit", name: "Yiğit" },
  { id: "efe", name: "Efe" },
];
/** Everything stored before users existed belongs to this user. */
export const LEGACY_OWNER = "yigit";

/**
 * Schema versions, applied in order inside one transaction each. Append only: a shipped
 * migration is never edited, so every hub reaches the same schema.
 */
const MIGRATIONS: readonly string[] = [
  `CREATE TABLE users (id TEXT PRIMARY KEY, name TEXT NOT NULL, created_at TEXT NOT NULL);
   CREATE TABLE devices (
     id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), name TEXT NOT NULL,
     token_hash TEXT NOT NULL, created_at TEXT NOT NULL, last_seen_at TEXT, revoked_at TEXT);
   CREATE TABLE tasks (
     id TEXT PRIMARY KEY, user_id TEXT NOT NULL, workspace_id TEXT NOT NULL,
     created_at TEXT NOT NULL, record TEXT NOT NULL);
   CREATE INDEX tasks_user ON tasks(user_id, created_at DESC);
   CREATE TABLE todos (
     id TEXT PRIMARY KEY, user_id TEXT NOT NULL, workspace_id TEXT NOT NULL, title TEXT NOT NULL,
     done INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, done_at TEXT);
   CREATE INDEX todos_user ON todos(user_id, workspace_id);
   CREATE TABLE schedules (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, data TEXT NOT NULL);
   CREATE TABLE artifacts (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at TEXT NOT NULL, meta TEXT NOT NULL);
   CREATE INDEX artifacts_user ON artifacts(user_id, created_at DESC);
   CREATE TABLE workspace_members (workspace_id TEXT NOT NULL, user_id TEXT NOT NULL, PRIMARY KEY (workspace_id, user_id));
   CREATE TABLE email (user_id TEXT PRIMARY KEY, data TEXT NOT NULL);
   CREATE TABLE migrations_done (name TEXT PRIMARY KEY, at TEXT NOT NULL);`,
  // v2: the Hub (what users share with each other) and its activity feed.
  `CREATE TABLE hub_items (
     id TEXT PRIMARY KEY, kind TEXT NOT NULL, ref TEXT NOT NULL, title TEXT NOT NULL,
     user_id TEXT NOT NULL, created_at TEXT NOT NULL, size INTEGER, artifact_kind TEXT);
   CREATE INDEX hub_items_at ON hub_items(created_at DESC);
   CREATE TABLE activity (id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, user_id TEXT NOT NULL, text TEXT NOT NULL);`,
  // v3: each user's app preferences (theme, chat text...), shared by their devices.
  `CREATE TABLE user_prefs (user_id TEXT PRIMARY KEY, data TEXT NOT NULL, updated_at TEXT NOT NULL);`,
];

/**
 * The hub's database: one SQLite file (~/.jarvis/jarvis.db) in WAL mode, so readers never
 * wait on the writer and Litestream can stream it. node:sqlite is built in: no native addon.
 */
export class JarvisDb {
  readonly raw: DatabaseSync;

  constructor(readonly file: string) {
    if (file !== ":memory:") ensureDir(dirname(file));
    this.raw = new DatabaseSync(file);
    if (file !== ":memory:") {
      try {
        chmodSync(file, PRIVATE_FILE_MODE);
      } catch {
        // Best effort, as for the JSON files.
      }
    }
    this.raw.exec("PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
    this.migrate();
    this.seedUsers();
  }

  private migrate(): void {
    const version = (this.raw.prepare("PRAGMA user_version").get() as { user_version: number }).user_version;
    for (let v = version; v < MIGRATIONS.length; v++) {
      this.tx(() => {
        this.raw.exec(MIGRATIONS[v]!);
        this.raw.exec(`PRAGMA user_version = ${v + 1}`);
      });
    }
  }

  private seedUsers(): void {
    const at = new Date().toISOString();
    const ins = this.raw.prepare("INSERT OR IGNORE INTO users (id, name, created_at) VALUES (?, ?, ?)");
    for (const u of SEED_USERS) ins.run(u.id, u.name, at);
  }

  /** Runs fn in one transaction; rolls back if it throws. Nested calls join the outer one. */
  tx<T>(fn: () => T): T {
    if (this.raw.isTransaction) return fn();
    this.raw.exec("BEGIN IMMEDIATE");
    try {
      const out = fn();
      this.raw.exec("COMMIT");
      return out;
    } catch (e) {
      this.raw.exec("ROLLBACK");
      throw e;
    }
  }

  all<T>(sql: string, ...params: SQLInputValue[]): T[] {
    return this.raw.prepare(sql).all(...params) as T[];
  }

  one<T>(sql: string, ...params: SQLInputValue[]): T | undefined {
    return this.raw.prepare(sql).get(...params) as T | undefined;
  }

  run(sql: string, ...params: SQLInputValue[]): void {
    this.raw.prepare(sql).run(...params);
  }

  users(): { id: string; name: string }[] {
    return this.all("SELECT id, name FROM users ORDER BY created_at, id");
  }

  userExists(id: string): boolean {
    return !!this.one("SELECT 1 AS x FROM users WHERE id = ?", id);
  }

  close(): void {
    if (this.raw.isOpen) this.raw.close();
  }
}
