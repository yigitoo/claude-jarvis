import { relative, resolve } from "node:path";
import { sha256Hex } from "../../util/crypto.js";
import { bashRememberKey, classifyBash } from "./bash.js";
import { filePathOf, isControlPath, isInside, isSecretPath } from "./paths.js";
import { summarizeTool } from "./summary.js";
import { DELEGATING_TOOLS, FILE_WRITE_TOOLS, JARVIS_MCP_PREFIX, READ_ONLY_TOOLS } from "./tools.js";
import type { Classification, ToolInput } from "./types.js";

type Verdict = Omit<Classification, "summary">;

const high = (reason: string, rememberKey: string): Verdict => ({ risk: "high", reason, autoApprovable: false, rememberKey });

function classifyFileWrite(tool: string, fp: string | null, workspace: string): Verdict {
  if (!fp) return high("Write without a path", `${tool}#nopath`);
  const abs = resolve(workspace, fp);
  if (isSecretPath(abs)) return high("Writes a secrets file", `${tool}#${abs}`);
  if (!isInside(workspace, abs)) return high("Writes outside the workspace", `${tool}#${abs}`);
  if (isControlPath(abs)) return high("Changes git hooks, CI workflows or Claude permissions", `${tool}#${abs}`);
  const dir = relative(workspace, resolve(abs, "..")) || ".";
  const family = tool === "MultiEdit" ? "Edit" : tool;
  return { risk: "medium", autoApprovable: true, rememberKey: `${family}:${dir}` };
}

function classifyRead(tool: string, fp: string | null, workspace: string): Verdict {
  if (fp && isSecretPath(resolve(workspace, fp))) return high("Reads a secrets file (contents would leave this computer)", `${tool}#${fp}`);
  if (fp && !isInside(workspace, fp)) return { risk: "medium", reason: "Reads outside the workspace", autoApprovable: false, rememberKey: `${tool}:outside` };
  return { risk: "low", autoApprovable: true, rememberKey: tool };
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
  if (tool.startsWith(JARVIS_MCP_PREFIX)) return { risk: "low", autoApprovable: true, rememberKey: tool };
  const reason = tool.startsWith("mcp__") ? "MCP tool from your agent configuration" : "Unknown tool";
  return { risk: "medium", reason, autoApprovable: false, rememberKey: tool };
}

/** Risk of a single tool call: low (read-only), medium (in-workspace change), high (destructive/egress/secrets). */
export function classify(tool: string, input: ToolInput, workspace: string): Classification {
  return { ...verdictFor(tool, input, workspace), summary: summarizeTool(tool, input, workspace) };
}
