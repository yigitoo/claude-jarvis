import type { ConfigStore } from "../config/config.js";
import type { WorkspaceConfig } from "../config/schema.js";
import { ProblemCode, ServiceError } from "../errors.js";
import { LEGACY_OWNER, type JarvisDb } from "./database.js";

/**
 * Who may use which project. Projects are defined in config.json (paths on this machine); the
 * members are in the database. A project with no members yet (added with `jarvis workspace add`
 * on the hub, or from before users) belongs to the hub's first user until it is shared.
 */
export class WorkspaceAccess {
  constructor(
    private readonly db: JarvisDb,
    private readonly config: ConfigStore,
  ) {}

  members(workspaceId: string): string[] {
    const rows = this.db.all<{ user_id: string }>("SELECT user_id FROM workspace_members WHERE workspace_id = ? ORDER BY user_id", workspaceId);
    return rows.length ? rows.map((r) => r.user_id) : [LEGACY_OWNER];
  }

  canUse(userId: string, workspaceId: string): boolean {
    return this.members(workspaceId).includes(userId);
  }

  /** The projects this user is a member of, in config order. */
  list(userId: string): WorkspaceConfig[] {
    return this.config.get().workspaces.filter((w) => this.canUse(userId, w.id));
  }

  /** The project if this user may use it; 404 otherwise (whether or not it exists). */
  get(userId: string, workspaceId: string): WorkspaceConfig {
    const w = this.config.workspace(workspaceId);
    if (!w || !this.canUse(userId, workspaceId)) throw new ServiceError(404, ProblemCode.notFound, "Project not found");
    return w;
  }

  /** A project someone just added: they are its first member. */
  created(workspaceId: string, userId: string): void {
    this.db.run("INSERT OR IGNORE INTO workspace_members (workspace_id, user_id) VALUES (?, ?)", workspaceId, userId);
  }

  /** Replace the member list (sharing). Must keep at least one member; ids are checked by the caller. */
  setMembers(workspaceId: string, members: readonly string[]): string[] {
    if (!members.length) throw new ServiceError(400, ProblemCode.validation, "A project needs at least one member");
    this.db.tx(() => {
      this.db.run("DELETE FROM workspace_members WHERE workspace_id = ?", workspaceId);
      for (const m of new Set(members)) this.db.run("INSERT INTO workspace_members (workspace_id, user_id) VALUES (?, ?)", workspaceId, m);
    });
    return this.members(workspaceId);
  }

  /** A removed project takes its member list with it. */
  forget(workspaceId: string): void {
    this.db.run("DELETE FROM workspace_members WHERE workspace_id = ?", workspaceId);
  }
}
