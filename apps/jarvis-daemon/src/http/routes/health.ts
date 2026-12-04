import type { Hono } from "hono";
import { PROTOCOL_VERSION, type Health } from "@superskill/protocol";
import { CLAUDE_CODE_AGENT_ID } from "../../agents/types.js";
import type { HttpDeps } from "../deps.js";
import { routeOf } from "../route-table.js";
import type { AppEnv } from "../types.js";

export function registerHealth(app: Hono<AppEnv>, d: HttpDeps): void {
  const { method, path } = routeOf("health");
  app.on(method, path, async (c) => {
    const cfg = d.config.get();
    const agents = await d.agents.detectAll();
    const claude = agents.find((a) => a.id === CLAUDE_CODE_AGENT_ID);
    const body: Health = {
      ok: true,
      name: cfg.name,
      version: d.version,
      protocol: PROTOCOL_VERSION,
      claude: { available: claude?.available ?? false, detail: claude?.detail },
      agents,
      brain: { enabled: cfg.brain.enabled, pages: d.brain.count() },
    };
    return c.json(body);
  });
}
