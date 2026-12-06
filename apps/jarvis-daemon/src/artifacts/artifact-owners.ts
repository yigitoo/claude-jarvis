import type { Artifact } from "@superskill/protocol";
import { LEGACY_OWNER, type JarvisDb } from "../db/database.js";
import type { ArtifactOwners } from "./artifact-service.js";

/**
 * Artifact owners in the artifacts table. Content and versions stay as files under ~/.jarvis/artifacts
 * (the stdio MCP process writes them too); the database only says whose each one is. The first time
 * an artifact is seen its owner is its task's owner, else the legacy owner (artifacts made before
 * there were users, or by `jarvis mcp` outside a task).
 */
export class SqliteArtifactOwners implements ArtifactOwners {
  private readonly cache = new Map<string, string>();

  constructor(
    private readonly db: JarvisDb,
    private readonly ownerOfTask: (taskId: string) => string | null,
  ) {}

  of(a: Artifact): string {
    const hit = this.cache.get(a.id);
    if (hit) return hit;
    const row = this.db.one<{ user_id: string }>("SELECT user_id FROM artifacts WHERE id = ?", a.id);
    let owner = row?.user_id;
    if (!owner) {
      owner = (a.taskId && this.ownerOfTask(a.taskId)) || LEGACY_OWNER;
      this.db.run("INSERT OR IGNORE INTO artifacts (id, user_id, created_at, meta) VALUES (?, ?, ?, ?)", a.id, owner, a.createdAt, JSON.stringify(a));
    }
    this.cache.set(a.id, owner);
    return owner;
  }

  taskOwner(taskId: string): string | null {
    return this.ownerOfTask(taskId);
  }

  forget(id: string): void {
    this.cache.delete(id);
    this.db.run("DELETE FROM artifacts WHERE id = ?", id);
  }
}
