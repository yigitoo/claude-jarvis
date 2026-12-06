import { resolve } from "node:path";
import type { TaskMode } from "@superskill/protocol";
import { classifyBash } from "./bash.js";
import { filePathOf, isInside } from "./paths.js";
import { ASK_MODE_TOOLS, FILE_WRITE_TOOLS, JARVIS_MCP_PREFIX } from "./tools.js";
import type { ToolInput } from "./types.js";

export type PolicyDecision = { action: "deny"; reason: string } | { action: "classify" };

const CLASSIFY: PolicyDecision = { action: "classify" };
/** Plan mode may only write here (relative to the workspace). */
export const PLAN_WRITE_ROOT = ["docs", "superskill"] as const;

type ModeRule = (tool: string, input: ToolInput, workspace: string) => PolicyDecision;

const askRule: ModeRule = (tool) => {
  if (ASK_MODE_TOOLS.includes(tool) || tool === "LS" || tool === "ToolSearch" || tool.startsWith(JARVIS_MCP_PREFIX)) return CLASSIFY;
  return { action: "deny", reason: `Ask mode is read-only; ${tool} is not available. Answer from what you can read.` };
};

const planRule: ModeRule = (tool, input, workspace) => {
  if (FILE_WRITE_TOOLS.has(tool)) {
    const fp = filePathOf(input);
    if (fp && isInside(resolve(workspace, ...PLAN_WRITE_ROOT), resolve(workspace, fp))) return CLASSIFY;
    return { action: "deny", reason: "Plan mode may only write under docs/superskill/. Do not edit code; describe the change in the plan instead." };
  }
  if (tool !== "Bash") return CLASSIFY;
  const command = typeof input.command === "string" ? input.command : "";
  if (classifyBash(command, workspace).risk === "low") return CLASSIFY;
  return { action: "deny", reason: "Plan mode allows only read-only shell commands (ls, cat, git status/log/diff, grep...)." };
};

const RULES: Record<TaskMode, ModeRule> = {
  ask: askRule,
  plan: planRule,
  build: () => CLASSIFY,
  full: () => CLASSIFY,
};

/** Mode policy, applied before risk classification. */
export function modePolicy(mode: TaskMode, tool: string, input: ToolInput, workspace: string): PolicyDecision {
  return RULES[mode](tool, input, workspace);
}
