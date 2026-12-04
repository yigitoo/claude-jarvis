/** Tool-name groups shared by the classifier, the mode policy and the Claude adapter. */
export const READ_ONLY_TOOLS: ReadonlySet<string> = new Set([
  "Read", "Grep", "Glob", "LS", "NotebookRead", "WebSearch", "WebFetch", "TodoWrite", "TodoRead",
  "Skill", "ToolSearch", "ListMcpResourcesTool", "ReadMcpResourceTool", "BashOutput", "ExitPlanMode",
]);
/** Tools that spawn sub-work whose own tool calls are checked individually. */
export const DELEGATING_TOOLS: ReadonlySet<string> = new Set(["Task", "Agent"]);
export const FILE_WRITE_TOOLS: ReadonlySet<string> = new Set(["Edit", "Write", "MultiEdit", "NotebookEdit"]);
/** Built-in tools available in ask mode. */
export const ASK_MODE_TOOLS: readonly string[] = ["Read", "Grep", "Glob", "WebSearch", "WebFetch", "Skill", "TodoWrite"];
/** Name of the daemon's own MCP server; its tools only touch ~/.jarvis (brain, artifacts). */
export const JARVIS_MCP_SERVER = "jarvis";
export const JARVIS_MCP_PREFIX = `mcp__${JARVIS_MCP_SERVER}__`;
