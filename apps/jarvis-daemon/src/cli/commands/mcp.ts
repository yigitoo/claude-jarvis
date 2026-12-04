import { runStdioMcp } from "../../mcp/stdio.js";
import type { CommandHandler } from "../io.js";

/** `jarvis mcp`: stdio MCP server (stdout is the protocol channel; never print to it). */
export const mcpCommand: CommandHandler = async (_args, { config }) => {
  await runStdioMcp(config);
  await new Promise<void>((resolve) => process.stdin.once("close", resolve));
  return 0;
};
