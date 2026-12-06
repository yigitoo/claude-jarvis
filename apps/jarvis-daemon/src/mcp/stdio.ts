import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { AdminClient } from "../admin/client.js";
import { adminPath, adminRoutes } from "../admin/contract.js";
import { ArtifactService } from "../artifacts/artifact-service.js";
import { ArtifactStore } from "../artifacts/artifact-store.js";
import { BrainHub } from "../brain/brain-hub.js";
import { LEGACY_OWNER } from "../db/database.js";
import type { ConfigStore } from "../config/config.js";
import type { EventPublisher } from "../events/bus.js";
import { JARVIS_MCP_SERVER } from "../security/risk/index.js";
import { VERSION } from "../version.js";
import { jarvisTools } from "./jarvis-tools.js";
import { toCallToolResult, type JarvisTool, type ToolContext } from "./tool-def.js";

/** Tells a running daemon about artifacts written by this process so phones update live. */
function daemonNotifier(admin: AdminClient): EventPublisher {
  return {
    publish(e) {
      if (e.type !== "artifact.updated") return;
      admin.request("POST", adminPath(adminRoutes.artifactChanged, e.artifact.id), null).catch(() => {
        // Daemon not running: the artifact is on disk and shows up next time.
      });
    },
  };
}

export function buildMcpServer(tools: readonly JarvisTool[], ctx: ToolContext): McpServer {
  const server = new McpServer({ name: JARVIS_MCP_SERVER, version: VERSION });
  for (const t of tools) {
    server.registerTool(t.name, { description: t.description, inputSchema: t.shape }, async (args: unknown) => toCallToolResult(await t.run(args, ctx)));
  }
  return server;
}

/** `jarvis mcp`: stdio MCP server exposing the brain + show_artifact to any MCP client. */
export async function runStdioMcp(config: ConfigStore): Promise<void> {
  const p = config.paths;
  const artifacts = new ArtifactService(new ArtifactStore(p.artifactsDir), daemonNotifier(new AdminClient(p)));
  const tools = jarvisTools({ brain: new BrainHub(p.brainDir).for(process.env.JARVIS_USER || LEGACY_OWNER), artifacts });
  const server = buildMcpServer(tools, { taskId: null, workspaceId: null });
  await server.connect(new StdioServerTransport());
}
