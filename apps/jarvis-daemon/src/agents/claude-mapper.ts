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

/** Map one Agent SDK message to zero or more normalized events (pure; unit-tested with fixtures). */
export function mapClaudeMessage(msg: SDKMessage): AgentEvent[] {
  switch (msg.type) {
    case "system":
      return msg.subtype === "init" ? [{ kind: "session", sessionId: msg.session_id }] : [];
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
