import type { Hono } from "hono";
import { IdSchema, WorkspaceDirQuerySchema, WorkspaceFileQuerySchema, WriteWorkspaceFileRequestSchema } from "@superskill/protocol";
import type { WorkspaceConfig } from "../../config/schema.js";
import { ProblemCode, ServiceError } from "../../errors.js";
import { WorkspaceFs } from "../../projects/workspace-fs.js";
import type { HttpDeps } from "../deps.js";
import { routeOf } from "../route-table.js";
import type { AppEnv } from "../types.js";
import { jsonBody, param, query } from "../validate.js";

/**
 * The code screen: browse, read and save a registered project's own files.
 *
 * Saving is the user's own edit from a paired device, not an agent tool call, so it does not go
 * through the approval queue (there is no one else to ask). What the risk model would hold for an
 * agent is instead refused or made read-only here: secret files are never served, files that change
 * what may run (git hooks, CI workflows, agent settings) are read-only, and the path must stay inside
 * the project after symlinks are resolved. Every call is in the audit log (route, device, project).
 */
export function registerFiles(app: Hono<AppEnv>, d: HttpDeps): void {
  const fsOf = (id: string): WorkspaceFs => {
    const w: WorkspaceConfig | undefined = d.config.get().workspaces.find((x) => x.id === id);
    if (!w) throw new ServiceError(404, ProblemCode.notFound, "Project not found");
    if (w.host) throw new ServiceError(400, ProblemCode.badRequest, "Server project", "Files on a server can't be opened in the editor yet.");
    return new WorkspaceFs(w.path);
  };

  const dir = routeOf("listWorkspaceDir");
  app.on(dir.method, dir.path, (c) => {
    const fs = fsOf(param(c, "id", IdSchema));
    return c.json(fs.list(query(c, WorkspaceDirQuerySchema).path));
  });

  const paths = routeOf("listWorkspacePaths");
  app.on(paths.method, paths.path, (c) => c.json(fsOf(param(c, "id", IdSchema)).paths()));

  const read = routeOf("readWorkspaceFile");
  app.on(read.method, read.path, (c) => {
    const fs = fsOf(param(c, "id", IdSchema));
    return c.json(fs.read(query(c, WorkspaceFileQuerySchema).path));
  });

  const write = routeOf("writeWorkspaceFile");
  app.on(write.method, write.path, async (c) => {
    const fs = fsOf(param(c, "id", IdSchema));
    const body = await jsonBody(c, WriteWorkspaceFileRequestSchema);
    return c.json(fs.write(body.path, body.content, body.baseHash));
  });
}
