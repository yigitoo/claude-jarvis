import { describe, expect, it } from "vitest";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { JarvisDb } from "../src/db/database.js";

describe("JarvisDb", () => {
  it("creates the schema in WAL mode with both users", () => {
    const file = join(mkdtempSync(join(tmpdir(), "jdb-")), "jarvis.db");
    const db = new JarvisDb(file);
    expect(db.one<{ journal_mode: string }>("PRAGMA journal_mode")?.journal_mode).toBe("wal");
    expect(db.users().map((u) => u.id).sort()).toEqual(["efe", "yigit"]);
    db.close();
    // Opening again migrates nothing twice and keeps the users.
    const again = new JarvisDb(file);
    expect(again.users()).toHaveLength(2);
    again.close();
  });

  it("rolls a failed transaction back", () => {
    const db = new JarvisDb(":memory:");
    expect(() =>
      db.tx(() => {
        db.run("INSERT INTO todos (id, user_id, workspace_id, title, created_at) VALUES ('t1','yigit','w','x','now')");
        throw new Error("boom");
      }),
    ).toThrow("boom");
    expect(db.all("SELECT * FROM todos")).toHaveLength(0);
  });
});

describe("JSON to SQLite migration", () => {
  it("imports the old files once, keeps them as .migrated, and changes nothing when run again", async () => {
    const { writeFileSync, mkdirSync, existsSync, readFileSync } = await import("node:fs");
    const { pathsFor } = await import("../src/config/paths.js");
    const { migrateJson } = await import("../src/db/migrate-json.js");
    // Stores register their own steps when their modules load.
    await import("../src/projects/issues.js");
    await import("../src/schedules/schedule-service.js");
    const home = mkdtempSync(join(tmpdir(), "jmig-"));
    const p = pathsFor(home);
    writeFileSync(p.devices, JSON.stringify({ devices: [{ id: "dev_1", name: "Phone", tokenHash: "h", createdAt: "2026-12-01T00:00:00.000Z", lastSeenAt: null, revokedAt: null }] }));
    mkdirSync(p.tasksDir);
    writeFileSync(join(p.tasksDir, "t_1.json"), JSON.stringify({ task: { id: "t_1", workspaceId: "w", createdAt: "2026-12-01T00:00:00.000Z" } }));
    writeFileSync(join(p.tasksDir, "broken.json"), "{ not json");
    writeFileSync(join(home, "todos.json"), JSON.stringify({ w: [{ id: "td_1", title: "Ship", done: false, createdAt: "2026-12-01T00:00:00.000Z", doneAt: null }] }));
    writeFileSync(p.schedules, "[]");
    const db = new JarvisDb(p.db);
    const first = migrateJson(db, p);
    expect(first.imported.devices).toBe(1);
    expect(first.imported.tasks).toBe(1);
    expect(first.imported.todos).toBe(1);
    // Everything from before users is the first user's.
    expect(db.all<{ user_id: string }>("SELECT user_id FROM devices").map((r) => r.user_id)).toEqual(["yigit"]);
    expect(db.all<{ user_id: string }>("SELECT user_id FROM tasks").map((r) => r.user_id)).toEqual(["yigit"]);
    expect(db.all<{ user_id: string }>("SELECT user_id FROM todos").map((r) => r.user_id)).toEqual(["yigit"]);
    // Old files are renamed, never deleted.
    expect(existsSync(p.devices)).toBe(false);
    expect(readFileSync(p.devices + ".migrated", "utf8")).toContain("dev_1");
    expect(existsSync(join(p.tasksDir + ".migrated", "t_1.json"))).toBe(true);
    // A second run (a restart) imports nothing and leaves the rows as they were.
    const counts = () => ["devices", "tasks", "todos", "schedules"].map((t) => db.one<{ n: number }>(`SELECT COUNT(*) AS n FROM ${t}`)?.n);
    const before = counts();
    expect(migrateJson(db, p).imported).toEqual({});
    expect(counts()).toEqual(before);
    db.close();
    // And again on a fresh connection, as the daemon would after a restart.
    const again = new JarvisDb(p.db);
    expect(migrateJson(again, p).imported).toEqual({});
    again.close();
  });
});
