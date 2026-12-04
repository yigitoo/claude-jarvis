import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { CliAgentAdapter, cliReadOnly, num, obj, str, type CliCommand, type CliRunState } from "./cli-adapter.js";
import type { AgentEvent, AgentRunInput } from "./types.js";


/**
 * Gemini's `plan` approval mode is read-only and is used for ask and plan (see cliReadOnly);
 * build uses `auto_edit`, which auto-approves edit tools only (others are refused headless). Never `yolo`.
 */
const approvalMode = (input: AgentRunInput): "plan" | "auto_edit" => (cliReadOnly(input.mode) ? "plan" : "auto_edit");

export interface GeminiOptions {
  /** Pass --sandbox (needs docker/podman or macOS seatbelt). */
  sandbox: () => boolean;
}

/**
 * Google Gemini CLI headless mode: `gemini -p <prompt> -o stream-json`
 * (events: init, message, tool_use, tool_result, error, result). Verified against gemini-cli 0.72.
 */
export class GeminiAdapter extends CliAgentAdapter {
  readonly id = "gemini" as const;
  readonly name = "Gemini CLI";
  readonly binary = "gemini";

  constructor(private readonly opts: GeminiOptions = { sandbox: () => false }) {
    super();
  }

  protected override authOk(): boolean | null {
    const env = process.env;
    if (env.GEMINI_API_KEY || env.GOOGLE_API_KEY || env.GOOGLE_GENAI_USE_VERTEXAI) return true;
    return existsSync(join(homedir(), ".gemini", "oauth_creds.json")) ? true : null;
  }

  command(input: AgentRunInput, bin: string, prompt: string): CliCommand {
    const args = ["-p", prompt, "-o", "stream-json", "--approval-mode", approvalMode(input)];
    if (input.resumeSessionId) args.push("--resume", input.resumeSessionId);
    if (input.model) args.push("-m", input.model);
    if (this.opts.sandbox()) args.push("--sandbox");
    return { bin, args, stdin: null };
  }

  mapLine(o: Record<string, unknown>, state: CliRunState): AgentEvent[] {
    switch (o.type) {
      case "init":
        return [{ kind: "session", sessionId: str(o.session_id) }];
      case "message": {
        if (o.role !== "assistant") return [];
        const text = str(o.content);
        state.text.push(text);
        return text ? [{ kind: "text", text }] : [];
      }
      case "tool_use":
        return [{ kind: "tool", toolUseId: str(o.tool_id), tool: str(o.tool_name), input: obj(o.parameters) }];
      case "tool_result": {
        const ok = o.status === "success";
        const summary = ok ? str(o.output) : str(obj(o.error).message) || "Tool error";
        return [{ kind: "tool_result", toolUseId: str(o.tool_id), ok, summary }];
      }
      case "error":
        if (o.severity === "error") state.error = str(o.message);
        return [];
      case "result": {
        const stats = obj(o.stats);
        state.usage = { inputTokens: num(stats.input_tokens), outputTokens: num(stats.output_tokens), durationMs: num(stats.duration_ms) };
        state.outcome = o.status === "success" ? "success" : "failure";
        return [];
      }
      default:
        return [];
    }
  }
}
