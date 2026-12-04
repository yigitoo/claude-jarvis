import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { TaskMode } from "@superskill/protocol";
import type { ToolInput } from "../security/risk/index.js";
import { CliAgentAdapter, num, obj, str, type CliCommand, type CliRunState } from "./cli-adapter.js";
import type { AgentEvent, AgentRunInput } from "./types.js";

/** Codex sandbox per Jarvis mode. Never danger-full-access, never bypass approvals. */
const SANDBOX: Record<TaskMode, "read-only" | "workspace-write"> = {
  ask: "read-only",
  plan: "workspace-write",
  build: "workspace-write",
};

interface ToolView {
  tool: string;
  input: ToolInput;
}

/** How each Codex item type is shown as a Jarvis tool call. */
const ITEM_TOOLS: Record<string, (item: Record<string, unknown>) => ToolView> = {
  command_execution: (i) => ({ tool: "Bash", input: { command: str(i.command) } }),
  file_change: (i) => {
    const changes = Array.isArray(i.changes) ? i.changes.map(obj) : [];
    return { tool: "Edit", input: { file_path: str(changes[0]?.path), changes } };
  },
  mcp_tool_call: (i) => ({ tool: `mcp__${str(i.server)}__${str(i.tool)}`, input: obj(i.arguments) }),
  web_search: (i) => ({ tool: "WebSearch", input: { query: str(i.query) } }),
};

function itemOk(item: Record<string, unknown>): boolean {
  if (item.type === "command_execution") return num(item.exit_code) === 0;
  return str(item.status) !== "failed";
}

/**
 * OpenAI Codex CLI via `codex exec --json` (JSONL events: thread.started, item.*,
 * turn.completed/failed). Verified against codex-cli 0.174 `codex exec --help`.
 */
export class CodexAdapter extends CliAgentAdapter {
  readonly id = "codex" as const;
  readonly name = "OpenAI Codex";
  readonly binary = "codex";

  protected override authOk(): boolean | null {
    const home = process.env.CODEX_HOME ?? join(homedir(), ".codex");
    return Boolean(process.env.OPENAI_API_KEY) || existsSync(join(home, "auth.json"));
  }

  command(input: AgentRunInput, bin: string, prompt: string): CliCommand {
    const sandbox = SANDBOX[input.mode];
    const common = ["--json", "--skip-git-repo-check", "-c", `sandbox_mode="${sandbox}"`, "-c", 'approval_policy="never"'];
    if (input.model) common.push("-m", input.model);
    const args = input.resumeSessionId
      ? ["exec", "resume", ...common, input.resumeSessionId, "-"]
      : ["exec", ...common, "-s", sandbox, "-C", input.cwd, "-"];
    return { bin, args, stdin: prompt };
  }

  mapLine(o: Record<string, unknown>, state: CliRunState): AgentEvent[] {
    switch (o.type) {
      case "thread.started":
        return [{ kind: "session", sessionId: str(o.thread_id) }];
      case "item.started":
      case "item.completed":
        return this.mapItem(obj(o.item), o.type === "item.completed", state);
      case "turn.completed": {
        const u = obj(o.usage);
        state.usage = { inputTokens: num(u.input_tokens), outputTokens: num(u.output_tokens) };
        state.outcome = "success";
        return [];
      }
      case "turn.failed":
        state.error = str(obj(o.error).message) || "Codex turn failed.";
        state.outcome = "failure";
        return [];
      case "error":
        state.error = str(o.message) || state.error;
        return [];
      default:
        return [];
    }
  }

  private mapItem(item: Record<string, unknown>, completed: boolean, state: CliRunState): AgentEvent[] {
    const id = str(item.id);
    const type = str(item.type);
    if (type === "agent_message") {
      if (!completed) return [];
      const text = str(item.text);
      state.text.push(text, "\n\n");
      return [{ kind: "text", text }];
    }
    if (type === "error") {
      state.error = str(item.message);
      return [];
    }
    const view = ITEM_TOOLS[type];
    if (!view) return [];
    const out: AgentEvent[] = [];
    if (!state.announced.has(id)) {
      state.announced.add(id);
      out.push({ kind: "tool", toolUseId: id, ...view(item) });
    }
    if (completed) out.push({ kind: "tool_result", toolUseId: id, ok: itemOk(item), summary: str(item.aggregated_output) || str(item.status) });
    return out;
  }
}
