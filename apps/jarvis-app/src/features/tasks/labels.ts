import { isTerminalTaskStatus, type TaskMode, type TaskStatus } from "@superskill/protocol";

export const statusLabel: Record<TaskStatus, string> = {
  queued: "Queued",
  running: "Running",
  waiting_approval: "Needs approval",
  succeeded: "Done",
  failed: "Failed",
  cancelled: "Cancelled",
};

export const modeLabel: Record<TaskMode, string> = { ask: "Ask", plan: "Plan", build: "Build" };
export const modeHint: Record<TaskMode, string> = {
  ask: "Read-only answer. Nothing on disk changes.",
  plan: "Writes plans and docs. No code edits.",
  build: "Full pipeline with code edits. Risky steps ask you first.",
};

/** Queued or running (anything not terminal). */
export const isActive = (s: TaskStatus): boolean => !isTerminalTaskStatus(s);
