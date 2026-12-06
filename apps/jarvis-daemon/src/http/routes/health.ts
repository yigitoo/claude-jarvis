import type { Hono } from "hono";
import { PROTOCOL_VERSION, RenameComputerRequestSchema, type Health } from "@superskill/protocol";
import { CLAUDE_CODE_AGENT_ID } from "../../agents/types.js";
import type { HttpDeps } from "../deps.js";
import { routeOf } from "../route-table.js";
import type { AppEnv } from "../types.js";
import { jsonBody } from "../validate.js";
import { bearerToken } from "../middleware/auth.js";

/** Agent detection scans PATH and reads ~/.claude.json: reuse it briefly instead of per request. */
const DETECT_TTL_MS = 30_000;
type Agents = Awaited<ReturnType<HttpDeps["agents"]["detectAll"]>>;
function agentCache(d: HttpDeps): () => Promise<Agents> {
  let detected: { at: number; agents: Promise<Agents> } | null = null;
  return () => {
    const now = Date.now();
    if (!detected || now - detected.at > DETECT_TTL_MS) {
      const agents = d.agents.detectAll();
      detected = { at: now, agents };
      agents.catch(() => (detected = null));
    }
    return detected.agents;
  };
}

/** Without a paired device: enough to say "a Jarvis is here", nothing about the machine. */
function publicHealth(d: HttpDeps): Health {
  return { ok: true, name: d.config.get().name, version: d.version, protocol: PROTOCOL_VERSION, claude: { available: false } };
}

async function health(d: HttpDeps, detectAgents: () => Promise<Agents>): Promise<Health> {
  const cfg = d.config.get();
  const agents = await detectAgents();
  const claude = agents.find((a) => a.id === CLAUDE_CODE_AGENT_ID);
  return {
    ok: true,
    name: cfg.name,
    version: d.version,
    protocol: PROTOCOL_VERSION,
    claude: { available: claude?.available ?? false, detail: claude?.detail },
    agents,
    brain: { enabled: cfg.brain.enabled, pages: d.brain.count(d.users.list().map((u) => u.id)) },
  };
}

export function registerHealth(app: Hono<AppEnv>, d: HttpDeps): void {
  const detectAgents = agentCache(d);
  const { method, path } = routeOf("health");
  // Public (the pairing screen probes it), but agent paths, credentials and memory size are
  // only for a paired device.
  app.on(method, path, async (c) => {
    const token = bearerToken(c.req.header("authorization"));
    const device = token ? d.devices.authenticate(token) : null;
    return c.json(device ? await health(d, detectAgents) : publicHealth(d));
  });

  // Rename this computer (Settings > Computer > Name). Paired devices only, like every route.
  const rename = routeOf("renameComputer");
  app.on(rename.method, rename.path, async (c) => {
    const { name } = await jsonBody(c, RenameComputerRequestSchema);
    d.config.update((cfg) => {
      cfg.name = name;
    });
    return c.json(await health(d, detectAgents));
  });
}
