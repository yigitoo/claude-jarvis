import { homedir } from "node:os";
import { join } from "node:path";
import { CliAgentAdapter, cliReadOnly, num, obj, str, type CliCommand, type CliRunState } from "./cli-adapter.js";
import type { AgentEvent, AgentRunInput } from "./types.js";

/** opencode's built-in read-only agent. */
const READ_ONLY_AGENT = "plan";

/**
 * opencode via `opencode run --format json` (events: step_start, text, tool_use,
 * step_finish, error; each carries sessionID + part). Without `--auto`, any
 * permission request is auto-rejected, which is the safe default we want.
 * EXPERIMENTAL: the JSON event shape is not a documented stable contract
 * (verified against opencode 1.19 output code).
 */
export class OpencodeAdapter extends CliAgentAdapter {
  readonly id = "opencode" as const;
  readonly name = "opencode";
  readonly binary = "opencode";
  override readonly experimental = true;

  /** The opencode installer puts it in ~/.opencode/bin, which the service's PATH doesn't have. */
  protected override installDirs(): string[] {
    return [join(homedir(), ".opencode", "bin"), ...super.installDirs()];
  }

  command(input: AgentRunInput, bin: string, prompt: string): CliCommand {
    const args = ["run", "--format", "json", "--dir", input.cwd];
    if (cliReadOnly(input.mode)) args.push("--agent", READ_ONLY_AGENT);
    if (input.resumeSessionId) args.push("--session", input.resumeSessionId);
    if (input.model) args.push("-m", input.model);
    args.push(prompt);
    return { bin, args, stdin: null };
  }

  mapLine(o: Record<string, unknown>, state: CliRunState): AgentEvent[] {
    const out: AgentEvent[] = [];
    const sessionId = str(o.sessionID);
    if (sessionId && !state.announced.has(`session:${sessionId}`)) {
      state.announced.add(`session:${sessionId}`);
      out.push({ kind: "session", sessionId });
    }
    const part = obj(o.part);
    switch (o.type) {
      case "text":
        state.text.push(str(part.text), "\n\n");
        out.push({ kind: "text", text: str(part.text) });
        break;
      case "tool_use":
        out.push(...this.mapTool(part));
        break;
      case "step_finish":
        this.addUsage(part, state);
        break;
      case "error":
        state.error = str(obj(obj(o.error).data).message) || str(obj(o.error).name) || "opencode error";
        state.outcome = "failure";
        break;
    }
    return out;
  }

  private mapTool(part: Record<string, unknown>): AgentEvent[] {
    const st = obj(part.state);
    const id = str(part.callID) || str(part.id);
    const ok = st.status === "completed";
    return [
      { kind: "tool", toolUseId: id, tool: str(part.tool), input: obj(st.input) },
      { kind: "tool_result", toolUseId: id, ok, summary: ok ? str(st.output) || str(st.title) : str(st.error) },
    ];
  }

  private addUsage(part: Record<string, unknown>, state: CliRunState): void {
    const tokens = obj(part.tokens);
    state.usage = {
      inputTokens: (state.usage.inputTokens ?? 0) + (num(tokens.input) ?? 0),
      outputTokens: (state.usage.outputTokens ?? 0) + (num(tokens.output) ?? 0),
      costUsd: (state.usage.costUsd ?? 0) + (num(part.cost) ?? 0),
    };
  }
}
