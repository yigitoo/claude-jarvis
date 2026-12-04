import { existsSync } from "node:fs";
import { join } from "node:path";
import type { Hono } from "hono";
import type { Workspace } from "@superskill/protocol";
import type { HttpDeps } from "../deps.js";
import { routeOf } from "../route-table.js";
import type { AppEnv } from "../types.js";

/** Read-only: workspaces are added on the computer (`jarvis workspace add`), never via the API. */
export function registerWorkspaces(app: Hono<AppEnv>, d: HttpDeps): void {
  const { method, path } = routeOf("workspaces");
  app.on(method, path, (c) => {
    const list: Workspace[] = d.config.get().workspaces.map((w) => ({
      id: w.id,
      name: w.name,
      path: w.path,
      hasSuperskill: existsSync(join(w.path, "docs", "superskill")),
    }));
    return c.json(list);
  });
}
