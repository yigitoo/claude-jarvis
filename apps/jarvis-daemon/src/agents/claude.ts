import type { HookCallback, Options, SDKUserMessage } from "@anthropic-ai/claude-agent-sdk";
import { ERROR_TAIL_LINES, STDERR_TAIL_LINES } from "../constants.js";
import { errorMessage } from "../errors.js";
import { toCallToolResult } from "../mcp/tool-def.js";
import { ASK_MODE_TOOLS, JARVIS_MCP_SERVER } from "../security/risk/index.js";
import { pushBounded } from "../util/array.js";
import { tailLines } from "../util/text.js";
import { VERSION } from "../version.js";
import { claudeAuthHint, findClaudeBinary } from "./claude-detect.js";
import { mapClaudeMessage } from "./claude-mapper.js";
import { CANCELLED_ERROR, CLAUDE_CODE_AGENT_ID, type AgentAdapter, type AgentDetection, type AgentEvent, type AgentRunInput } from "./types.js";

type SdkModule = typeof import("@anthropic-ai/claude-agent-sdk");
export type SdkLoader = () => Promise<SdkModule>;

const HOOK_TIMEOUT_SECONDS = 3600;
const DENIED_MESSAGE = "Denied by Jarvis.";

/** Images go in as a streaming user message (content blocks); plain text otherwise. */
function buildPrompt(input: AgentRunInput): string | AsyncIterable<SDKUserMessage> {
  if (input.attachments.length === 0) return input.prompt;
  const message: SDKUserMessage = {
    type: "user",
    parent_tool_use_id: null,
    message: {
      role: "user",
      content: [
        ...input.attachments.map((a) => ({ type: "image" as const, source: { type: "base64" as const, media_type: a.mediaType, data: a.dataBase64 } })),
        { type: "text" as const, text: input.prompt },
      ],
    },
  };
  return (async function* () {
    yield message;
  })();
}

/** Primary adapter: Claude Code via the Agent SDK, with per-tool approvals relayed to the phone. */
export class ClaudeCodeAdapter implements AgentAdapter {
  readonly id = CLAUDE_CODE_AGENT_ID;
  readonly name = "Claude Code";
  readonly supportsApprovals = true;
  readonly supportsResume = true;

  constructor(private readonly loadSdk: SdkLoader = () => import("@anthropic-ai/claude-agent-sdk")) {}

  async detect(): Promise<AgentDetection> {
    const bin = findClaudeBinary();
    const auth = claudeAuthHint();
    const detail = bin ? auth.detail : "Claude Agent SDK native binary not found for this platform (reinstall the daemon's dependencies).";
    return { id: this.id, name: this.name, available: bin !== null && auth.signedIn !== false, detail, supportsApprovals: true, supportsResume: true };
  }

  /**
   * PreToolUse hook: runs for EVERY tool call (even ones the user's settings auto-allow),
   * so mode policy, risk classification and phone approvals always apply.
   */
  private guardHook(input: AgentRunInput, signal: AbortSignal): HookCallback {
    return async (hookInput) => {
      if (hookInput.hook_event_name !== "PreToolUse") return {};
      const toolInput = (hookInput.tool_input as Record<string, unknown> | null) ?? {};
      const d = await input.canUseTool(hookInput.tool_name, toolInput, { signal, toolUseId: hookInput.tool_use_id });
      const permissionDecision = d.behavior === "allow" ? "allow" : "deny";
      const permissionDecisionReason = d.behavior === "allow" ? "Approved by Jarvis." : (d.message ?? DENIED_MESSAGE);
      return { hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision, permissionDecisionReason } };
    };
  }

  buildOptions(sdk: SdkModule, input: AgentRunInput, abortController: AbortController, onStderr: (s: string) => void): Options {
    const jarvisServer = sdk.createSdkMcpServer({
      name: JARVIS_MCP_SERVER,
      version: VERSION,
      tools: input.tools.list.map((t) => sdk.tool(t.name, t.description, t.shape, async (args) => toCallToolResult(await t.run(args, input.tools.ctx)))),
    });
    const options: Options = {
      cwd: input.cwd,
      abortController,
      permissionMode: "default",
      canUseTool: async (toolName, toolInput, { signal, toolUseID }) => {
        const d = await input.canUseTool(toolName, toolInput, { signal, toolUseId: toolUseID });
        return d.behavior === "allow" ? { behavior: "allow", updatedInput: toolInput } : { behavior: "deny", message: d.message ?? DENIED_MESSAGE };
      },
      hooks: { PreToolUse: [{ hooks: [this.guardHook(input, abortController.signal)], timeout: HOOK_TIMEOUT_SECONDS }] },
      // user + project + local settings: CLAUDE.md and the installed superskill skill are available.
      settingSources: ["user", "project", "local"],
      systemPrompt: { type: "preset", preset: "claude_code", append: input.systemAppend },
      tools: input.mode === "ask" ? [...ASK_MODE_TOOLS] : { type: "preset", preset: "claude_code" },
      mcpServers: { [JARVIS_MCP_SERVER]: jarvisServer },
      maxTurns: input.maxTurns,
      env: { ...process.env, CLAUDE_AGENT_SDK_CLIENT_APP: `jarvis-daemon/${VERSION}` },
      stderr: onStderr,
    };
    if (input.resumeSessionId) options.resume = input.resumeSessionId;
    if (input.model) options.model = input.model;
    return options;
  }

  async *run(input: AgentRunInput): AsyncIterable<AgentEvent> {
    const sdk = await this.loadSdk();
    const abortController = new AbortController();
    const onAbort = (): void => abortController.abort();
    if (input.signal.aborted) abortController.abort();
    input.signal.addEventListener("abort", onAbort, { once: true });
    const stderr: string[] = [];
    const options = this.buildOptions(sdk, input, abortController, (s) => pushBounded(stderr, s, STDERR_TAIL_LINES));
    let sawResult = false;
    try {
      for await (const msg of sdk.query({ prompt: buildPrompt(input), options })) {
        for (const ev of mapClaudeMessage(msg)) {
          sawResult ||= ev.kind === "result";
          yield ev;
        }
        // A result from anything but Claude's own result message (a sign-in that keeps failing)
        // ends the run now instead of waiting out Claude Code's retries.
        if (sawResult && msg.type !== "result") {
          abortController.abort();
          return;
        }
      }
      if (!sawResult) yield { kind: "result", ok: false, text: "", error: input.signal.aborted ? CANCELLED_ERROR : "Claude ended without a result." };
    } catch (err) {
      const tail = tailLines(stderr.join(""), ERROR_TAIL_LINES);
      const error = input.signal.aborted ? CANCELLED_ERROR : `${errorMessage(err)}${tail ? ` (${tail})` : ""}`;
      yield { kind: "result", ok: false, text: "", error };
    } finally {
      input.signal.removeEventListener("abort", onAbort);
    }
  }
}
