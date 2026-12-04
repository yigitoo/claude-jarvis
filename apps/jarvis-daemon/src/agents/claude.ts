import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { join } from "node:path";
import type { AgentAdapter, AgentEvent, AgentRunInput } from "./types.js";
import { ASK_MODE_TOOLS } from "../risk.js";
import { VERSION } from "../version.js";

type SdkModule = typeof import("@anthropic-ai/claude-agent-sdk");
type SDKMessage = import("@anthropic-ai/claude-agent-sdk").SDKMessage;
type Options = import("@anthropic-ai/claude-agent-sdk").Options;
type HookCallback = import("@anthropic-ai/claude-agent-sdk").HookCallback;

/**
 * Locate the native Claude Code binary the Agent SDK ships as a per-platform
 * optional dependency (same lookup order the SDK uses).
 */
export function findClaudeBinary(): string | null {
  const require = createRequire(import.meta.url);
  const plat = process.platform;
  const arch = process.arch;
  const ext = plat === "win32" ? ".exe" : "";
  const base = "@anthropic-ai/claude-agent-sdk";
  const candidates = plat === "linux" ? [`${base}-linux-${arch}`, `${base}-linux-${arch}-musl`] : [`${base}-${plat}-${arch}`];
  for (const c of candidates) {
    try {
      const p = require.resolve(`${c}/claude${ext}`);
      if (existsSync(p)) return p;
    } catch {
      /* not installed for this platform */
    }
  }
  return null;
}

/** Best-effort sign-in check without starting a session. */
export function claudeAuthHint(env: NodeJS.ProcessEnv = process.env): { signedIn: boolean | null; detail: string } {
  if (env.ANTHROPIC_API_KEY) return { signedIn: true, detail: "ANTHROPIC_API_KEY is set" };
  if (env.CLAUDE_CODE_OAUTH_TOKEN) return { signedIn: true, detail: "CLAUDE_CODE_OAUTH_TOKEN is set" };
  if (env.CLAUDE_CODE_USE_BEDROCK || env.CLAUDE_CODE_USE_VERTEX || env.CLAUDE_CODE_USE_FOUNDRY) return { signedIn: true, detail: "cloud provider configured via env" };
  const home = homedir();
  if (existsSync(join(home, ".claude", ".credentials.json"))) return { signedIn: true, detail: "Claude Code credentials found" };
  try {
    const j = JSON.parse(readFileSync(join(home, ".claude.json"), "utf8")) as Record<string, unknown>;
    if (j.oauthAccount) return { signedIn: true, detail: "Claude Code account found (~/.claude.json)" };
  } catch {
    /* no file */
  }
  return { signedIn: null, detail: "No Claude sign-in found. Run `claude` once and /login (or set ANTHROPIC_API_KEY)." };
}

function toolResultText(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((b) => (b && typeof b === "object" && (b as { type?: string }).type === "text" ? String((b as { text?: unknown }).text ?? "") : ""))
      .filter(Boolean)
      .join("\n");
  }
  return "";
}

/**
 * Map one SDK message to zero or more normalized events.
 * Exported for unit tests with recorded message fixtures.
 */
export function mapClaudeMessage(msg: SDKMessage): AgentEvent[] {
  const out: AgentEvent[] = [];
  switch (msg.type) {
    case "system":
      if (msg.subtype === "init") out.push({ kind: "session", sessionId: msg.session_id });
      break;
    case "assistant": {
      const content = msg.message?.content ?? [];
      for (const block of content as Array<Record<string, unknown>>) {
        if (block.type === "text" && msg.parent_tool_use_id === null && typeof block.text === "string" && block.text.trim()) {
          out.push({ kind: "text", text: block.text });
        } else if (block.type === "tool_use") {
          out.push({ kind: "tool", toolUseId: String(block.id), tool: String(block.name), input: (block.input as Record<string, unknown>) ?? {} });
        }
      }
      break;
    }
    case "user": {
      const content = msg.message?.content;
      if (Array.isArray(content)) {
        for (const block of content as unknown as Array<Record<string, unknown>>) {
          if (block.type === "tool_result") {
            out.push({ kind: "tool_result", toolUseId: String(block.tool_use_id), ok: block.is_error !== true, summary: toolResultText(block.content) });
          }
        }
      }
      break;
    }
    case "result": {
      const usage = {
        inputTokens: msg.usage?.input_tokens,
        outputTokens: msg.usage?.output_tokens,
        costUsd: msg.total_cost_usd,
        durationMs: msg.duration_ms,
      };
      if (msg.subtype === "success" && !msg.is_error) {
        out.push({ kind: "result", ok: true, text: msg.result, usage });
      } else {
        const errors = "errors" in msg && Array.isArray(msg.errors) ? msg.errors : [];
        const text = msg.subtype === "success" ? msg.result : "";
        const why =
          msg.subtype === "error_max_turns" ? "Stopped: reached the max turn limit." :
          msg.subtype === "error_max_budget_usd" ? "Stopped: reached the budget limit." :
          errors.join("; ") || text || `Claude run failed (${msg.subtype}).`;
        out.push({ kind: "result", ok: false, text, error: why, usage });
      }
      break;
    }
    default:
      break;
  }
  return out;
}

export class ClaudeCodeAdapter implements AgentAdapter {
  readonly id = "claude-code" as const;
  readonly name = "Claude Code";
  readonly supportsApprovals = true;
  readonly supportsResume = true;

  constructor(private readonly loadSdk: () => Promise<SdkModule> = () => import("@anthropic-ai/claude-agent-sdk")) {}

  async detect() {
    const bin = findClaudeBinary();
    const auth = claudeAuthHint();
    const available = bin !== null && auth.signedIn !== false;
    const detail = bin ? auth.detail : "Claude Agent SDK native binary not found for this platform (reinstall the daemon's dependencies).";
    return { id: this.id, name: this.name, available, detail, supportsApprovals: true, supportsResume: true };
  }

  buildOptions(input: AgentRunInput, abortController: AbortController, stderrSink: (s: string) => void): Options {
    const guard: HookCallback = async (hookInput) => {
      if (hookInput.hook_event_name !== "PreToolUse") return {};
      // Enforce mode policy + force a permission prompt (=> canUseTool) for anything not low risk,
      // even if the user's own settings would auto-allow it.
      const decision = await input.canUseTool(hookInput.tool_name, (hookInput.tool_input as Record<string, unknown>) ?? {}, {
        signal: abortController.signal,
        toolUseId: hookInput.tool_use_id,
      });
      if (decision.behavior === "deny") {
        return { hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: decision.message ?? "Denied by Jarvis." } };
      }
      return { hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "allow", permissionDecisionReason: "Approved by Jarvis." } };
    };

    const opts: Options = {
      cwd: input.cwd,
      abortController,
      // Manual approvals through canUseTool/hooks; never bypass.
      permissionMode: "default",
      canUseTool: async (toolName, toolInput, { signal, toolUseID }) => {
        const d = await input.canUseTool(toolName, toolInput, { signal, toolUseId: toolUseID });
        return d.behavior === "allow" ? { behavior: "allow", updatedInput: toolInput } : { behavior: "deny", message: d.message ?? "Denied by Jarvis." };
      },
      hooks: { PreToolUse: [{ hooks: [guard], timeout: 3600 }] },
      // Load user + project settings so CLAUDE.md and the installed superskill skill are available.
      settingSources: ["user", "project", "local"],
      systemPrompt: { type: "preset", preset: "claude_code", append: input.systemAppend },
      maxTurns: input.maxTurns,
      env: { ...process.env, CLAUDE_AGENT_SDK_CLIENT_APP: `jarvis-daemon/${VERSION}` },
      stderr: stderrSink,
    };
    if (input.mode === "ask") opts.tools = [...ASK_MODE_TOOLS];
    else opts.tools = { type: "preset", preset: "claude_code" };
    if (input.resumeSessionId) opts.resume = input.resumeSessionId;
    if (input.model) opts.model = input.model;
    return opts;
  }

  async *run(input: AgentRunInput): AsyncIterable<AgentEvent> {
    const sdk = await this.loadSdk();
    const abortController = new AbortController();
    const onAbort = () => abortController.abort();
    if (input.signal.aborted) abortController.abort();
    input.signal.addEventListener("abort", onAbort, { once: true });
    const stderrTail: string[] = [];
    const options = this.buildOptions(input, abortController, (s) => {
      stderrTail.push(s);
      if (stderrTail.length > 20) stderrTail.shift();
    });
    let sawResult = false;
    try {
      const q = sdk.query({ prompt: input.prompt, options });
      for await (const msg of q) {
        for (const ev of mapClaudeMessage(msg)) {
          if (ev.kind === "result") sawResult = true;
          yield ev;
        }
      }
      if (!sawResult) {
        yield { kind: "result", ok: false, text: "", error: input.signal.aborted ? "Cancelled." : "Claude ended without a result." };
      }
    } catch (err) {
      if (input.signal.aborted) {
        yield { kind: "result", ok: false, text: "", error: "Cancelled." };
        return;
      }
      const tail = stderrTail.join("").trim().split("\n").slice(-3).join(" | ");
      yield { kind: "result", ok: false, text: "", error: `${(err as Error).message}${tail ? ` (${tail})` : ""}` };
    } finally {
      input.signal.removeEventListener("abort", onAbort);
    }
  }
}
