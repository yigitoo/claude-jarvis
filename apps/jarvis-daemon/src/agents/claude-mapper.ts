import type { SDKMessage, SDKResultMessage } from "@anthropic-ai/claude-agent-sdk";
import type { AgentEvent, Usage } from "./types.js";

type Block = { type?: string } & Record<string, unknown>;

function blockText(b: Block): string {
  return b.type === "text" && typeof b.text === "string" ? b.text : "";
}

function toolResultText(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return (content as Block[]).map(blockText).filter(Boolean).join("\n");
}

function mapAssistant(content: Block[], isSubagent: boolean): AgentEvent[] {
  const out: AgentEvent[] = [];
  for (const block of content) {
    const text = blockText(block);
    if (text.trim() && !isSubagent) out.push({ kind: "text", text });
    if (block.type === "tool_use") {
      out.push({ kind: "tool", toolUseId: String(block.id), tool: String(block.name), input: (block.input as Record<string, unknown> | undefined) ?? {} });
    }
  }
  return out;
}

function mapToolResults(content: unknown): AgentEvent[] {
  if (!Array.isArray(content)) return [];
  return (content as Block[])
    .filter((b) => b.type === "tool_result")
    .map((b) => ({ kind: "tool_result", toolUseId: String(b.tool_use_id), ok: b.is_error !== true, summary: toolResultText(b.content) }));
}

const FAILURE_TEXT: Partial<Record<SDKResultMessage["subtype"], string>> = {
  error_max_turns: "Stopped: reached the max turn limit.",
  error_max_budget_usd: "Stopped: reached the budget limit.",
};

function mapResult(msg: SDKResultMessage): AgentEvent {
  const usage: Usage = {
    inputTokens: msg.usage.input_tokens,
    outputTokens: msg.usage.output_tokens,
    costUsd: msg.total_cost_usd,
    durationMs: msg.duration_ms,
  };
  if (msg.subtype === "success") {
    if (!msg.is_error) return { kind: "result", ok: true, text: msg.result, usage };
    return { kind: "result", ok: false, text: msg.result, error: msg.result || "Claude reported an error.", usage };
  }
  const error = FAILURE_TEXT[msg.subtype] ?? (msg.errors.join("; ") || `Claude run failed (${msg.subtype}).`);
  return { kind: "result", ok: false, text: "", error, usage };
}

/**
 * API errors that retrying cannot fix: the sign-in or the account is the problem. Claude Code
 * still retries them (ten times with backoff, about three minutes in a real run with an invalid
 * API key), during which the task showed only "Running". The first retry is let through, since a
 * 401 can be an expired OAuth token that Claude Code refreshes before retrying.
 */
const CREDENTIAL_ERRORS: ReadonlySet<string> = new Set([
  "authentication_failed",
  "oauth_org_not_allowed",
  "account_on_hold",
  "verification_required",
  "billing_error",
  "cloud_credential_error",
]);
const CREDENTIAL_RETRY_LIMIT = 2;

function mapApiRetry(msg: Extract<SDKMessage, { subtype: "api_retry" }>): AgentEvent[] {
  if (!CREDENTIAL_ERRORS.has(msg.error) || msg.attempt < CREDENTIAL_RETRY_LIMIT) return [];
  const status = msg.error_status === null ? "" : `HTTP ${msg.error_status}, `;
  const error = `Claude Code can't use its sign-in: the Claude API refused ${msg.attempt} requests in a row (${status}${msg.error}). Run \`claude\` and /login on this computer, or check ANTHROPIC_API_KEY, then try again.`;
  return [{ kind: "result", ok: false, text: "", error }];
}

/** Map one Agent SDK message to zero or more normalized events (pure; unit-tested with fixtures). */
export function mapClaudeMessage(msg: SDKMessage): AgentEvent[] {
  switch (msg.type) {
    case "system":
      if (msg.subtype === "init") return [{ kind: "session", sessionId: msg.session_id }];
      return msg.subtype === "api_retry" ? mapApiRetry(msg) : [];
    case "assistant":
      return mapAssistant((msg.message.content ?? []) as unknown as Block[], msg.parent_tool_use_id !== null);
    case "user":
      return mapToolResults(msg.message.content);
    case "result":
      return [mapResult(msg)];
    default:
      return [];
  }
}
