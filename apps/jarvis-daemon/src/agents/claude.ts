import { spawn } from "node:child_process";
import { homedir } from "node:os";
import type { HookCallback, Options, SDKUserMessage, SpawnOptions, SpawnedProcess } from "@anthropic-ai/claude-agent-sdk";
import type { PlanUsage, PlanWindow } from "@superskill/protocol";
import { ERROR_TAIL_LINES, STDERR_TAIL_LINES } from "../constants.js";
import { errorMessage } from "../errors.js";
import { toCallToolResult } from "../mcp/tool-def.js";
import { ASK_MODE_TOOLS, JARVIS_MCP_SERVER } from "../security/risk/index.js";
import { pushBounded } from "../util/array.js";
import { tailLines } from "../util/text.js";
import { forwardableEnv, remoteClaudeArgv, remoteCommand, sshArgs } from "../remote/ssh.js";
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

/**
 * Runs the Claude Code process on a server instead of here: the same argv over `ssh host`, in the
 * project folder there. The SDK still talks to it over stdin/stdout, so approvals, hooks and the
 * in-process Jarvis tools work exactly as they do locally.
 */
export function sshClaudeSpawner(host: string, path: string): (o: SpawnOptions) => SpawnedProcess {
  return (o) => {
    const cmd = remoteCommand(path, remoteClaudeArgv(o.command, o.args), forwardableEnv(o.env));
    return spawn("ssh", sshArgs(host, cmd), { cwd: homedir(), env: process.env, stdio: ["pipe", "pipe", "pipe"], signal: o.signal, windowsHide: true });
  };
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
    if (input.host) options.spawnClaudeCodeProcess = sshClaudeSpawner(input.host, input.cwd);
    if (input.resumeSessionId) options.resume = input.resumeSessionId;
    if (input.model) options.model = input.model;
    if (input.effort) options.effort = input.effort;
    // Claude in Chrome: web work happens in the user's own browser (tools mcp__claude-in-chrome__*,
    // each one through the approval gate). Not on a server, and not in read-only Ask mode.
    if (input.browser && !input.host && input.mode !== "ask") options.extraArgs = { chrome: null };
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
      const q = sdk.query({ prompt: buildPrompt(input), options });
      for await (const msg of q) {
        for (const ev of mapClaudeMessage(msg)) {
          sawResult ||= ev.kind === "result";
          // On a claude.ai plan the cost is not billed: attach the plan's limits instead.
          if (ev.kind === "result" && msg.type === "result" && ev.usage) {
            const plan = await planUsage(q);
            if (plan) ev.usage = { ...ev.usage, plan };
          }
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

/** How long the run waits for the plan's usage before reporting without it. */
const PLAN_USAGE_TIMEOUT_MS = 3000;

interface UsageWindow {
  utilization: number | null;
  utilization_precise?: number | null;
  resets_at: string | null;
}

function planWindow(w: UsageWindow | null | undefined): PlanWindow | undefined {
  const pct = w?.utilization_precise ?? w?.utilization;
  if (typeof pct !== "number" || !Number.isFinite(pct)) return undefined;
  return { percent: Math.min(100, Math.max(0, pct)), resetsAt: w?.resets_at ?? null };
}

interface RateLimits {
  five_hour?: UsageWindow | null;
  seven_day?: UsageWindow | null;
  seven_day_opus?: UsageWindow | null;
  seven_day_sonnet?: UsageWindow | null;
  model_scoped?: Array<UsageWindow & { display_name?: string }> | null;
  extra_usage?: { is_enabled?: boolean; monthly_limit?: number | null; used_credits?: number | null; utilization?: number | null; currency?: string | null } | null;
}

const num = (n: unknown): number | null => (typeof n === "number" && Number.isFinite(n) ? n : null);

/** Every window the plan reports: session, weekly, per model (Fable, Opus, Sonnet) and extra usage. */
export function planFromRateLimits(subscription: string | null, rl: RateLimits): PlanUsage | null {
  const plan: PlanUsage = { subscription };
  const five = planWindow(rl.five_hour);
  const week = planWindow(rl.seven_day);
  if (five) plan.fiveHour = five;
  if (week) plan.sevenDay = week;
  const models: NonNullable<PlanUsage["models"]> = [];
  for (const m of rl.model_scoped ?? []) {
    const w = planWindow(m);
    const name = m.display_name?.trim().slice(0, 60);
    if (w && name && !models.some((x) => x.name === name)) models.push({ name, ...w });
  }
  for (const [name, w] of [["Opus", rl.seven_day_opus], ["Sonnet", rl.seven_day_sonnet]] as const) {
    const pw = planWindow(w);
    if (pw && !models.some((x) => x.name === name)) models.push({ name, ...pw });
  }
  if (models.length) plan.models = models.slice(0, 12);
  const x = rl.extra_usage;
  if (x && typeof x.is_enabled === "boolean") {
    const pct = num(x.utilization);
    plan.extraUsage = {
      enabled: x.is_enabled,
      usedCredits: num(x.used_credits) !== null ? Math.max(0, num(x.used_credits)!) : null,
      monthlyLimit: num(x.monthly_limit) !== null ? Math.max(0, num(x.monthly_limit)!) : null,
      percent: pct === null ? null : Math.min(100, Math.max(0, pct)),
      currency: typeof x.currency === "string" ? x.currency.slice(0, 8) : null,
    };
  }
  return plan.fiveHour || plan.sevenDay || plan.models ? plan : null;
}

/**
 * The claude.ai plan's 5-hour and weekly usage (the data behind Claude Code's /usage), or null
 * for API keys and when the SDK can't tell. Experimental in the SDK: any failure means "no plan".
 */
async function planUsage(q: object): Promise<PlanUsage | null> {
  const fn = (q as { usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET?: (o: { skipBehaviors: boolean }) => Promise<unknown> })
    .usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET;
  if (typeof fn !== "function") return null;
  try {
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), PLAN_USAGE_TIMEOUT_MS).unref?.());
    const r = (await Promise.race([fn.call(q, { skipBehaviors: true }), timeout])) as {
      subscription_type?: string | null;
      rate_limits_available?: boolean;
      rate_limits?: RateLimits | null;
    } | null;
    if (!r?.rate_limits_available || !r.rate_limits) return null;
    return planFromRateLimits(r.subscription_type ?? null, r.rate_limits);
  } catch {
    return null;
  }
}
