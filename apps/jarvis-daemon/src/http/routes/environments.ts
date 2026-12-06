import type { Hono } from "hono";
import { AddServerRequestSchema, CloneGithubRepoRequestSchema, IdSchema, ServerTargetSchema } from "@superskill/protocol";
import { ConfigError } from "../../config/config.js";
import { ProblemCode, ServiceError } from "../../errors.js";
import { sshConfigHosts } from "../../remote/ssh.js";
import type { HttpDeps } from "../deps.js";
import { routeOf } from "../route-table.js";
import type { AppEnv } from "../types.js";
import { jsonBody, param } from "../validate.js";
import { workspaceView } from "./workspaces.js";

const invalid = (title: string, e: unknown): never => {
  if (e instanceof ConfigError) throw new ServiceError(422, ProblemCode.validation, title, e.message);
  throw e;
};

/**
 * Where tasks can run besides a local folder: a GitHub repository (cloned into a folder the daemon
 * picks under ~/.jarvis/repos) or a folder on a server reached over SSH with the person's own keys.
 */
export function registerEnvironments(app: Hono<AppEnv>, d: HttpDeps): void {
  const repos = routeOf("githubRepos");
  app.on(repos.method, repos.path, async (c) => c.json(await d.github.list()));

  const clone = routeOf("cloneGithubRepo");
  app.on(clone.method, clone.path, async (c) => {
    const { repo } = await jsonBody(c, CloneGithubRepoRequestSchema);
    try {
      const { workspace, created } = await d.github.clone(repo);
      return c.json(workspaceView(d, workspace), created ? 201 : 200);
    } catch (e) {
      return invalid(`Couldn't clone ${repo}`, e);
    }
  });

  const hosts = routeOf("sshHosts");
  app.on(hosts.method, hosts.path, (c) => c.json({ hosts: sshConfigHosts() }));

  const check = routeOf("checkServer");
  app.on(check.method, check.path, async (c) => {
    const { host, path } = await jsonBody(c, ServerTargetSchema);
    return c.json(await d.checkServer(host, path));
  });

  const add = routeOf("addServer");
  app.on(add.method, add.path, async (c) => {
    const { host, path, name } = await jsonBody(c, AddServerRequestSchema);
    const probe = await d.checkServer(host, path);
    if (!probe.ok) throw new ServiceError(422, ProblemCode.validation, "Couldn't reach the server", probe.detail);
    try {
      return c.json(workspaceView(d, d.config.addRemoteWorkspace(host, probe.path ?? path, name)), 201);
    } catch (e) {
      return invalid("Couldn't add the server", e);
    }
  });

  const remove = routeOf("removeWorkspace");
  app.on(remove.method, remove.path, (c) => {
    const id = param(c, "id", IdSchema);
    const w = d.config.workspace(id);
    if (!w) throw new ServiceError(404, ProblemCode.notFound, "Project not found");
    // Local folders allowed on the computer stay a computer-side decision (`jarvis workspace remove`).
    if (!w.host && !w.repo) throw new ServiceError(403, ProblemCode.forbidden, "Remove this folder on the computer", "Run `jarvis workspace remove` there.");
    // Removing it under a running task would fail the queue with "Unknown workspace".
    if (d.tasks.hasActive(id)) throw new ServiceError(409, ProblemCode.conflict, "Jarvis is working in this project", "Wait for its chats to finish or stop them, then remove it.");
    d.config.removeWorkspace(id);
    return c.body(null, 204);
  });
}

