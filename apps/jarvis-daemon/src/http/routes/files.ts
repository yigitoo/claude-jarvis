import type { Hono } from "hono";
import { IdSchema, WorkspaceDirQuerySchema, WorkspaceFileQuerySchema, WriteWorkspaceFileRequestSchema } from "@superskill/protocol";
import type { WorkspaceConfig } from "../../config/schema.js";
import { RemoteWorkspaceFs } from "../../projects/remote-fs.js";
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
  // A server project's files are reached over SSH with the same rules; a local one directly.
  // Only a member's devices reach a project's files; anyone else gets the same 404 as a missing project.
  const fsOf = (c: { get: (k: "device") => { userId: string } }, id: string): WorkspaceFs | RemoteWorkspaceFs => {
    const w: WorkspaceConfig = d.access.get(c.get("device").userId, id);
    if (w.host) return new RemoteWorkspaceFs(w.host, w.path);
    return new WorkspaceFs(w.path);
  };

  const dir = routeOf("listWorkspaceDir");
  app.on(dir.method, dir.path, async (c) => {
    const fs = fsOf(c, param(c, "id", IdSchema));
    return c.json(await fs.list(query(c, WorkspaceDirQuerySchema).path));
  });

  const paths = routeOf("listWorkspacePaths");
  app.on(paths.method, paths.path, async (c) => c.json(await fsOf(c, param(c, "id", IdSchema)).paths()));

  const read = routeOf("readWorkspaceFile");
  app.on(read.method, read.path, async (c) => {
    const fs = fsOf(c, param(c, "id", IdSchema));
    return c.json(await fs.read(query(c, WorkspaceFileQuerySchema).path));
  });

  // The viewers' bytes: no-store, and never sniffed into something the browser would run.
  const raw = routeOf("readWorkspaceRaw");
  app.on(raw.method, raw.path, async (c) => {
    const fs = fsOf(c, param(c, "id", IdSchema));
    const file = await fs.raw(query(c, WorkspaceFileQuerySchema).path);
    return new Response(new Uint8Array(file.bytes), {
      headers: { "Content-Type": "application/octet-stream", "Content-Length": String(file.bytes.length), "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "sandbox" },
    });
  });

  const write = routeOf("writeWorkspaceFile");
  app.on(write.method, write.path, async (c) => {
    const fs = fsOf(c, param(c, "id", IdSchema));
    const body = await jsonBody(c, WriteWorkspaceFileRequestSchema);
    return c.json(await fs.write(body.path, body.content, body.baseHash));
  });
}
