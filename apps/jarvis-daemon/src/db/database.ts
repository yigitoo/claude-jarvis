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
  // v4: the vault (secrets encrypted with AES-256-GCM; the key lives in ~/.jarvis/vault.key, never
  // here) and each user's database connections and query history.
  `CREATE TABLE vault_secrets (
     id TEXT PRIMARY KEY, user_id TEXT NOT NULL, name TEXT NOT NULL, kind TEXT NOT NULL,
     key_id TEXT NOT NULL, iv BLOB NOT NULL, tag BLOB NOT NULL, data BLOB NOT NULL, length INTEGER NOT NULL,
     created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
   CREATE INDEX vault_secrets_user ON vault_secrets(user_id, name);
   CREATE TABLE db_connections (
     id TEXT PRIMARY KEY, user_id TEXT NOT NULL, data TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
   CREATE INDEX db_connections_user ON db_connections(user_id, created_at);
   CREATE TABLE db_history (
     id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, connection_id TEXT NOT NULL, query TEXT NOT NULL,
     database TEXT, at TEXT NOT NULL, ok INTEGER NOT NULL, write INTEGER NOT NULL, rows INTEGER, duration_ms INTEGER, error TEXT);
   CREATE INDEX db_history_conn ON db_history(user_id, connection_id, id DESC);`,
  // v5: each user's Library (files kept on the hub; bytes in ~/.jarvis/library/<user>/<id>).
  `CREATE TABLE library_folders (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, name TEXT NOT NULL, created_at TEXT NOT NULL);
   CREATE INDEX library_folders_user ON library_folders(user_id, name);
   CREATE TABLE library_files (
     id TEXT PRIMARY KEY, user_id TEXT NOT NULL, name TEXT NOT NULL, media_type TEXT NOT NULL, size INTEGER NOT NULL,
     sha256 TEXT NOT NULL, folder_id TEXT, favorite INTEGER NOT NULL DEFAULT 0, source TEXT NOT NULL, task_id TEXT,
     has_thumb INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, used_at TEXT);
   CREATE INDEX library_files_user ON library_files(user_id, created_at DESC);
   CREATE INDEX library_files_hash ON library_files(user_id, sha256);`,
  // v6: the vault as a password manager: website logins (address and username in the clear, so
  // lists and matching work), a second encrypted blob for the TOTP secret and notes, and a
  // per-item "use without asking" switch.
  `ALTER TABLE vault_secrets ADD COLUMN url TEXT;
   ALTER TABLE vault_secrets ADD COLUMN username TEXT;
   ALTER TABLE vault_secrets ADD COLUMN extra_iv BLOB;
   ALTER TABLE vault_secrets ADD COLUMN extra_tag BLOB;
   ALTER TABLE vault_secrets ADD COLUMN extra BLOB;
   ALTER TABLE vault_secrets ADD COLUMN has_totp INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE vault_secrets ADD COLUMN has_notes INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE vault_secrets ADD COLUMN auto_fill INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE vault_secrets ADD COLUMN used_at TEXT;`,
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
