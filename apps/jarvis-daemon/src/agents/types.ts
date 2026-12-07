import type { AgentId, ClaudeEffort, AgentInfo, Attachment, TaskMode, UsageSchema } from "@superskill/protocol";
import type { z } from "zod";
import type { JarvisTool, ToolContext } from "../mcp/tool-def.js";
import type { ToolInput } from "../security/risk/index.js";

export type Usage = z.infer<typeof UsageSchema>;

/** The primary agent; tasks recorded before `Task.agent` existed ran on it. */
export const CLAUDE_CODE_AGENT_ID = "claude-code" satisfies AgentId;
/** Error text of a run that ended because the task was cancelled. */
export const CANCELLED_ERROR = "Cancelled.";

/** Normalized events every adapter yields; the task runner maps them to protocol events. */
export type AgentEvent =
  | { kind: "session"; sessionId: string }
  | { kind: "text"; text: string }
  | { kind: "tool"; toolUseId: string; tool: string; input: ToolInput }
  | { kind: "tool_result"; toolUseId: string; ok: boolean; summary: string }
  | { kind: "result"; ok: boolean; text: string; error?: string; usage?: Usage };

export interface PermissionDecision {
  behavior: "allow" | "deny";
  /** Shown to the agent on deny. */
  message?: string;
}

export type CanUseTool = (tool: string, input: ToolInput, opts: { signal: AbortSignal; toolUseId?: string }) => Promise<PermissionDecision>;

export interface AgentRunInput {
  taskId: string;
  prompt: string;
  mode: TaskMode;
  /** Absolute workspace path; the agent's cwd (a path on `host` when set). */
  cwd: string;
  /** SSH destination when the project lives on a server: the agent runs there. Null = this computer. */
  host?: string | null;
  /** Session id of the task being continued (follow-up), if any. */
  resumeSessionId: string | null;
  /** Jarvis instructions + brain notes for the system prompt. */
  systemAppend: string;
  attachments: readonly Attachment[];
  /** Jarvis tools (brain, show_artifact) the adapter should expose in-process when it can. */
  tools: { list: readonly JarvisTool[]; ctx: ToolContext };
  model: string | null;
  maxTurns: number;
  /** Reasoning effort for the run; null leaves the agent's own default. */
  effort?: ClaudeEffort | null;
  /** Let the agent drive the user's browser through the Claude in Chrome extension (Claude Code only). */
  browser?: boolean;
  signal: AbortSignal;
  /** Mode policy + risk classifier + phone approval. Only adapters with supportsApprovals call it. */
  canUseTool: CanUseTool;
}

export type AgentDetection = Omit<AgentInfo, "isDefault">;

export interface AgentAdapter {
  readonly id: AgentId;
  readonly name: string;
  readonly supportsApprovals: boolean;
  readonly supportsResume: boolean;
  /** Availability check (binary present, signed in if checkable). Must not throw. */
  detect(): Promise<AgentDetection>;
  run(input: AgentRunInput): AsyncIterable<AgentEvent>;
}
