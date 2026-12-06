import type { Hono } from "hono";
import { ListSkillsQuerySchema, type AgentSkillsResponse } from "@superskill/protocol";
import { listSkills } from "../../agents/skills.js";
import type { HttpDeps } from "../deps.js";
import { routeOf } from "../route-table.js";
import type { AppEnv } from "../types.js";

/** GET /v1/skills: the active agent's skills and commands, for "/" in the composer. */
export function registerSkills(app: Hono<AppEnv>, d: HttpDeps): void {
  const list = routeOf("listSkills");
  app.on(list.method, list.path, (c) => {
    const q = ListSkillsQuerySchema.safeParse({ agent: c.req.query("agent") || undefined, workspaceId: c.req.query("workspaceId") || undefined });
    const cfg = d.config.get();
    const agent = (q.success ? q.data.agent : undefined) ?? cfg.defaultAgent;
    // A project you are not a member of is treated as no project: its skills are not yours to see.
    const ws = q.success && q.data.workspaceId && d.access.canUse(c.get("device").userId, q.data.workspaceId) ? cfg.workspaces.find((w) => w.id === q.data.workspaceId) : undefined;
    // A workspace on a server: its project folder isn't on this computer, only the user's skills are.
    const workspacePath = ws && !ws.host ? ws.path : null;
    const body: AgentSkillsResponse = { agent, skills: listSkills(agent, workspacePath).map(({ path: _path, ...s }) => s) };
    return c.json(body);
  });
}
