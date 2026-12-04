import type { AgentId, AgentInfo, TaskMode } from "@superskill/protocol";

/** Normalized events every adapter yields; the task manager maps them to protocol events. */
export type AgentEvent =
  | { kind: "session"; sessionId: string }
  | { kind: "text"; text: string }
  | { kind: "tool"; toolUseId: string; tool: string; input: Record<string, unknown> }
  | { kind: "tool_result"; toolUseId: string; ok: boolean; summary: string }
  | {
      kind: "result";
      ok: boolean;
      text: string;
      error?: string;
      usage?: { inputTokens?: number; outputTokens?: number; costUsd?: number; durationMs?: number };
    };

export interface PermissionDecision {
  behavior: "allow" | "deny";
  /** Shown to the agent on deny. */
  message?: string;
}

export interface AgentRunInput {
  taskId: string;
  prompt: string;
  mode: TaskMode;
  /** Absolute workspace path; the agent's cwd. */
  cwd: string;
  /** Session id of the task being continued (follow-up), if any. */
  resumeSessionId: string | null;
  /** Extra context for the system prompt (Jarvis instructions + brain notes). */
  systemAppend: string;
  model: string | null;
  maxTurns: number;
  signal: AbortSignal;
  /**
   * Ask Jarvis whether a tool call may run (mode policy, risk classifier,
   * phone approval). Only adapters with supportsApprovals call this.
   */
  canUseTool: (tool: string, input: Record<string, unknown>, opts: { signal: AbortSignal; toolUseId?: string }) => Promise<PermissionDecision>;
}

export interface AgentAdapter {
  readonly id: AgentId;
  readonly name: string;
  readonly supportsApprovals: boolean;
  readonly supportsResume: boolean;
  readonly experimental?: boolean;
  /** Availability check (binary present, signed in if checkable). Must not throw. */
  detect(): Promise<Omit<AgentInfo, "isDefault">>;
  run(input: AgentRunInput): AsyncIterable<AgentEvent>;
}
