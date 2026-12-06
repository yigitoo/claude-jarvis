import { existsSync } from "node:fs";
import { join } from "node:path";
import type { Hono } from "hono";
import { AddWorkspaceFileRequestSchema, IdSchema, PatchWorkspaceRequestSchema, SetWorkspaceMembersRequestSchema, WORKSPACE_FILE_MAX_BYTES, type Workspace } from "@superskill/protocol";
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
export function workspaceView(d: Pick<HttpDeps, "projectFiles" | "access">, w: WorkspaceConfig): Workspace {
  return {
    id: w.id,
    name: w.name,
    path: w.path,
    hasSuperskill: !w.host && existsSync(join(w.path, "docs", "superskill")),
    ...(w.icon ? { icon: w.icon } : {}),
    contextFiles: d.projectFiles.list(w.id),
    ...(w.host ? { host: w.host } : {}),
    ...(w.repo ? { repo: w.repo } : {}),
    members: d.access.members(w.id),
  };
}

export function registerWorkspaces(app: Hono<AppEnv>, d: HttpDeps): void {
  const view = (w: WorkspaceConfig): Workspace => workspaceView(d, w);
  // Only projects you are a member of exist for you: anything else is a 404, like a missing one.
  const me = (c: { get: (k: "device") => { userId: string } }): string => c.get("device").userId;
  const find = (c: { get: (k: "device") => { userId: string } }, id: string): WorkspaceConfig => d.access.get(me(c), id);

  const list = routeOf("workspaces");
  app.on(list.method, list.path, (c) => c.json(d.access.list(me(c)).map(view)));

  const members = routeOf("setWorkspaceMembers");
  app.on(members.method, members.path, async (c) => {
    const id = param(c, "id", IdSchema);
    find(c, id);
    const body = await jsonBody(c, SetWorkspaceMembersRequestSchema);
    const unknown = body.members.filter((u) => !d.users.get(u));
    if (unknown.length) throw new ServiceError(422, ProblemCode.validation, "Unknown user", `No user ${unknown.join(", ")} on this Jarvis.`);
    // You can share or stop sharing, but not lock yourself out of your own project.
    if (!body.members.includes(me(c))) throw new ServiceError(422, ProblemCode.validation, "Keep yourself in the project", "To leave a project, ask another member to remove you.");
    const before = d.access.members(id);
    const after = d.access.setMembers(id, body.members);
    // Old and new members both refresh their project lists (one gains it, the other loses it).
    d.changed([...new Set([...before, ...after])], "workspaces", id);
    // The feed names a project only once it is shared (a private one stays out of it).
    const added = after.filter((u) => !before.includes(u)).map((u) => d.users.get(u)?.name ?? u);
    if (added.length) d.hub.note(me(c), `shared the project ${find(c, id).name} with ${added.join(", ")}`);
    return c.json(view(find(c, id)));
  });

  const patch = routeOf("patchWorkspace");
  app.on(patch.method, patch.path, async (c) => {
    const id = param(c, "id", IdSchema);
    find(c, id);
    const body = await jsonBody(c, PatchWorkspaceRequestSchema);
    d.config.update((cfg) => {
      const w = cfg.workspaces.find((x) => x.id === id);
      if (!w) return;
      if (body.name !== undefined) w.name = body.name;
      if (body.icon === null) delete w.icon;
      else if (body.icon !== undefined) w.icon = body.icon;
    });
    d.changed(d.access.members(id), "workspaces", id);
    return c.json(view(find(c, id)));
  });

  const add = routeOf("addWorkspaceFile");
  app.on(add.method, add.path, async (c) => {
    const id = param(c, "id", IdSchema);
    find(c, id);
    const { name, data } = await jsonBody(c, AddWorkspaceFileRequestSchema);
    const bytes = Buffer.from(data, "base64");
    if (bytes.length > WORKSPACE_FILE_MAX_BYTES) throw new ServiceError(413, ProblemCode.payloadTooLarge, "File too large", "Context files can be up to 2 MB.");
    d.projectFiles.add(id, name, bytes);
    d.changed(d.access.members(id), "workspaces", id);
    return c.json(view(find(c, id)), 201);
  });

  const del = routeOf("deleteWorkspaceFile");
  app.on(del.method, del.path, (c) => {
    const id = param(c, "id", IdSchema);
    find(c, id);
    const name = c.req.param("name") ?? ""; // Hono already decoded it; decoding again breaks "50%.txt"
    if (!AddWorkspaceFileRequestSchema.shape.name.safeParse(name).success || !d.projectFiles.remove(id, name)) {
      throw new ServiceError(404, ProblemCode.notFound, "File not found");
    }
    d.changed(d.access.members(id), "workspaces", id);
    return c.json(view(find(c, id)));
  });
}
