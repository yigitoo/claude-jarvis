import { existsSync } from "node:fs";
import { join } from "node:path";
import type { Hono } from "hono";
import { AddWorkspaceFileRequestSchema, IdSchema, PatchWorkspaceRequestSchema, WORKSPACE_FILE_MAX_BYTES, type Workspace } from "@superskill/protocol";
import type { WorkspaceConfig } from "../../config/schema.js";
import { ProblemCode, ServiceError } from "../../errors.js";
import type { HttpDeps } from "../deps.js";
import { routeOf } from "../route-table.js";
import type { AppEnv } from "../types.js";
import { jsonBody, param } from "../validate.js";

/**
 * Local folders are added on the computer (`jarvis workspace add`), never via the API: the app can
 * rename one, pick its icon and attach context files, but never point Jarvis at a folder here.
 * (A GitHub clone goes into a folder the daemon picks; a server project is a path on that server.
 * See routes/environments.ts.)
 */
export function workspaceView(d: Pick<HttpDeps, "projectFiles">, w: WorkspaceConfig): Workspace {
  return {
    id: w.id,
    name: w.name,
    path: w.path,
    hasSuperskill: !w.host && existsSync(join(w.path, "docs", "superskill")),
    ...(w.icon ? { icon: w.icon } : {}),
    contextFiles: d.projectFiles.list(w.id),
    ...(w.host ? { host: w.host } : {}),
    ...(w.repo ? { repo: w.repo } : {}),
  };
}

export function registerWorkspaces(app: Hono<AppEnv>, d: HttpDeps): void {
  const view = (w: WorkspaceConfig): Workspace => workspaceView(d, w);
  const find = (id: string): WorkspaceConfig => {
    const w = d.config.get().workspaces.find((x) => x.id === id);
    if (!w) throw new ServiceError(404, ProblemCode.notFound, "Project not found");
    return w;
  };

  const list = routeOf("workspaces");
  app.on(list.method, list.path, (c) => c.json(d.config.get().workspaces.map(view)));

  const patch = routeOf("patchWorkspace");
  app.on(patch.method, patch.path, async (c) => {
    const id = param(c, "id", IdSchema);
    find(id);
    const body = await jsonBody(c, PatchWorkspaceRequestSchema);
    d.config.update((cfg) => {
      const w = cfg.workspaces.find((x) => x.id === id);
      if (!w) return;
      if (body.name !== undefined) w.name = body.name;
      if (body.icon === null) delete w.icon;
      else if (body.icon !== undefined) w.icon = body.icon;
    });
    return c.json(view(find(id)));
  });

  const add = routeOf("addWorkspaceFile");
  app.on(add.method, add.path, async (c) => {
    const id = param(c, "id", IdSchema);
    find(id);
    const { name, data } = await jsonBody(c, AddWorkspaceFileRequestSchema);
    const bytes = Buffer.from(data, "base64");
    if (bytes.length > WORKSPACE_FILE_MAX_BYTES) throw new ServiceError(413, ProblemCode.payloadTooLarge, "File too large", "Context files can be up to 2 MB.");
    d.projectFiles.add(id, name, bytes);
    return c.json(view(find(id)), 201);
  });

  const del = routeOf("deleteWorkspaceFile");
  app.on(del.method, del.path, (c) => {
    const id = param(c, "id", IdSchema);
    find(id);
    const name = c.req.param("name") ?? ""; // Hono already decoded it; decoding again breaks "50%.txt"
    if (!AddWorkspaceFileRequestSchema.shape.name.safeParse(name).success || !d.projectFiles.remove(id, name)) {
      throw new ServiceError(404, ProblemCode.notFound, "File not found");
    }
    return c.json(view(find(id)));
  });
}
