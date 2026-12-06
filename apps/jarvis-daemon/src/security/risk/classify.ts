import { relative, resolve } from "node:path";
import { sha256Hex } from "../../util/crypto.js";
import { bashRememberKey, classifyBash } from "./bash.js";
import { filePathOf, isControlPath, isInside, isSecretPath } from "./paths.js";
import { summarizeTool } from "./summary.js";
import { DELEGATING_TOOLS, FILE_WRITE_TOOLS, JARVIS_MCP_PREFIX, READ_ONLY_TOOLS } from "./tools.js";
import type { Classification, ToolInput } from "./types.js";

type Verdict = Omit<Classification, "summary">;

const high = (reason: string, rememberKey: string): Verdict => ({ risk: "high", reason, autoApprovable: false, rememberKey });
const critical = (reason: string, rememberKey: string): Verdict => ({ ...high(reason, rememberKey), critical: true });

function classifyFileWrite(tool: string, fp: string | null, workspace: string): Verdict {
  if (!fp) return high("Write without a path", `${tool}#nopath`);
  const abs = resolve(workspace, fp);
  if (isSecretPath(abs)) return critical("Writes a secrets file", `${tool}#${abs}`);
  if (!isInside(workspace, abs)) return high("Writes outside the workspace", `${tool}#${abs}`);
  if (isControlPath(abs)) return high("Changes git hooks, CI workflows or Claude permissions", `${tool}#${abs}`);
  const dir = relative(workspace, resolve(abs, "..")) || ".";
  const family = tool === "MultiEdit" ? "Edit" : tool;
  return { risk: "medium", autoApprovable: true, rememberKey: `${family}:${dir}` };
}

function classifyRead(tool: string, fp: string | null, workspace: string): Verdict {
  if (fp && isSecretPath(resolve(workspace, fp))) return critical("Reads a secrets file (contents would leave this computer)", `${tool}#${fp}`);
  if (fp && !isInside(workspace, fp)) return { risk: "medium", reason: "Reads outside the workspace", autoApprovable: false, rememberKey: `${tool}:outside` };
  return { risk: "low", autoApprovable: true, rememberKey: tool };
}

/** The Claude in Chrome extension's tools (`claude --chrome`): they act in the user's own, signed-in browser. */
export const CHROME_MCP_PREFIX = "mcp__claude-in-chrome__";
const CHROME_READS = new Set(["tabs_context_mcp", "read_page", "get_page_text", "find", "read_console_messages", "read_network_requests", "list_connected_browsers"]);
const CHROME_MOVES = new Set(["navigate", "tabs_create_mcp", "tabs_close_mcp", "resize_window", "select_browser", "switch_browser", "gif_creator"]);
const CHROME_CODE = new Set(["javascript_tool", "file_upload", "upload_image"]);

/**
 * Reading a page is low; opening and moving between pages is asked once per task; clicking and
 * typing (which can send, buy or post as the user) is asked each kind of time it isn't remembered;
 * running script in a signed-in page or uploading a file is high.
 */
function classifyChrome(tool: string): Verdict {
  const name = tool.slice(CHROME_MCP_PREFIX.length);
  if (CHROME_READS.has(name)) return { risk: "low", autoApprovable: true, rememberKey: tool };
  if (CHROME_MOVES.has(name)) return { risk: "medium", reason: "Opens or switches pages in your browser", autoApprovable: true, rememberKey: `${CHROME_MCP_PREFIX}tabs` };
  if (CHROME_CODE.has(name)) return high(name === "javascript_tool" ? "Runs script in a page where you are signed in" : "Uploads a file from this computer to a web page", tool);
  return { risk: "medium", reason: "Clicks or types in your browser, where you are signed in", autoApprovable: false, rememberKey: tool };
}

function verdictFor(tool: string, input: ToolInput, workspace: string): Verdict {
  const fp = filePathOf(input);
  if (tool === "Bash") {
    const command = typeof input.command === "string" ? input.command : "";
    const r = classifyBash(command, workspace);
    return { ...r, rememberKey: r.risk === "high" ? `Bash#${sha256Hex(command)}` : bashRememberKey(command) };
  }
  if (FILE_WRITE_TOOLS.has(tool)) return classifyFileWrite(tool, fp, workspace);
  if (READ_ONLY_TOOLS.has(tool) || DELEGATING_TOOLS.has(tool)) return classifyRead(tool, fp, workspace);
  // Mail leaves under the user's name: always asked, never remembered for the task.
  if (tool === `${JARVIS_MCP_PREFIX}send_email`) return critical("Sends an email from your account", `send_email#${sha256Hex(JSON.stringify(input))}`);
  if (tool.startsWith(JARVIS_MCP_PREFIX)) return { risk: "low", autoApprovable: true, rememberKey: tool };
  if (tool.startsWith(CHROME_MCP_PREFIX)) return classifyChrome(tool);
  const reason = tool.startsWith("mcp__") ? "MCP tool from your agent configuration" : "Unknown tool";
  return { risk: "medium", reason, autoApprovable: false, rememberKey: tool };
}

/** Risk of a single tool call: low (read-only), medium (in-workspace change), high (destructive/egress/secrets). */
export function classify(tool: string, input: ToolInput, workspace: string): Classification {
  return { ...verdictFor(tool, input, workspace), summary: summarizeTool(tool, input, workspace) };
}
