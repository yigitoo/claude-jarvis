import { existsSync, readdirSync, renameSync, statSync } from "node:fs";
import { join } from "node:path";
import type { Paths } from "../config/paths.js";
import { readJson } from "../util/fs.js";
import { LEGACY_OWNER, type JarvisDb } from "./database.js";

/** Suffix a JSON file or folder gets once its contents are in the database. Never deleted. */
export const MIGRATED_SUFFIX = ".migrated";

export interface MigrationReport {
  /** name -> rows imported this run (absent when the step had nothing to do or already ran). */
  imported: Record<string, number>;
}

interface Step {
  name: string;
  /** The file or folder this step reads; renamed with MIGRATED_SUFFIX after a successful import. */
  source: (p: Paths) => string;
  /** Import, return the number of rows. Runs inside a transaction; must be idempotent (INSERT OR IGNORE). */
  run: (db: JarvisDb, source: string) => number;
}

interface LegacyTask {
  task?: { id?: string; workspaceId?: string; createdAt?: string };
  userId?: string;
}

const at = (): string => new Date().toISOString();

const STEPS: Step[] = [
  {
    name: "devices",
    source: (p) => p.devices,
    run: (db, file) => {
      const f = readJson<{ devices?: Array<{ id: string; name: string; tokenHash: string; createdAt: string; lastSeenAt: string | null; revokedAt: string | null; userId?: string }> }>(file, {});
      let n = 0;
      for (const d of f.devices ?? []) {
        db.run(
          "INSERT OR IGNORE INTO devices (id, user_id, name, token_hash, created_at, last_seen_at, revoked_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
          d.id,
          d.userId ?? LEGACY_OWNER,
          d.name,
          d.tokenHash,
          d.createdAt,
          d.lastSeenAt ?? null,
          d.revokedAt ?? null,
        );
        n++;
      }
      return n;
    },
  },
  {
    name: "tasks",
    source: (p) => p.tasksDir,
    run: (db, dir) => {
      let n = 0;
      for (const f of readdirSync(dir)) {
        if (!f.endsWith(".json")) continue;
        let rec: LegacyTask | null;
        try {
          rec = readJson<LegacyTask | null>(join(dir, f), null);
        } catch (err) {
          // A file that never parsed stays where it is; the rest move on.
          console.error(`jarvis: skipped unreadable ${f}: ${(err as Error).message}`);
          continue;
        }
        const t = rec?.task;
        if (!t?.id || !t.workspaceId || !t.createdAt) continue;
        const owned = { ...rec, userId: rec?.userId ?? LEGACY_OWNER };
        db.run("INSERT OR IGNORE INTO tasks (id, user_id, workspace_id, created_at, record) VALUES (?, ?, ?, ?, ?)", t.id, owned.userId, t.workspaceId, t.createdAt, JSON.stringify(owned));
        n++;
      }
      return n;
    },
  },
];

/** Extra steps registered by stores (todos, schedules, ...), run after the built-in ones. */
const extra: Step[] = [];
export function registerJsonMigration(step: Step): void {
  if (!extra.some((s) => s.name === step.name)) extra.push(step);
}

/**
 * Moves what was kept in JSON files under ~/.jarvis into the database, once. Each step runs in
 * one transaction and is recorded in migrations_done; its file is then renamed `<name>.migrated`
 * (kept, never deleted). Running it again does nothing; a crash between the import and the rename
 * only means the next start skips the step (it is recorded) and finishes the rename.
 */
export function migrateJson(db: JarvisDb, paths: Paths): MigrationReport {
  const report: MigrationReport = { imported: {} };
  for (const step of [...STEPS, ...extra]) {
    const src = step.source(paths);
    const done = !!db.one("SELECT 1 AS x FROM migrations_done WHERE name = ?", `json:${step.name}`);
    if (!done && existsSync(src) && (statSync(src).isDirectory() || statSync(src).size > 0)) {
      report.imported[step.name] = db.tx(() => {
        const n = step.run(db, src);
        db.run("INSERT INTO migrations_done (name, at) VALUES (?, ?)", `json:${step.name}`, at());
        return n;
      });
    } else if (!done) {
      // Nothing to import (a fresh hub): record it so a file appearing later isn't taken for old data.
      db.run("INSERT OR IGNORE INTO migrations_done (name, at) VALUES (?, ?)", `json:${step.name}`, at());
    }
    if (existsSync(src) && !existsSync(src + MIGRATED_SUFFIX) && db.one("SELECT 1 AS x FROM migrations_done WHERE name = ?", `json:${step.name}`)) {
      renameSync(src, src + MIGRATED_SUFFIX);
    }
  }
  return report;
}
