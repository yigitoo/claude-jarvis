import { Hammer, ListTodo, MessageCircleQuestion, ShieldOff, type LucideIcon } from "lucide-react";
import { isTerminalTaskStatus, type TaskMode, type TaskStatus } from "@superskill/protocol";

export const statusLabel: Record<TaskStatus, string> = {
  queued: "Queued",
  running: "Running",
  waiting_approval: "Needs approval",
  succeeded: "Done",
  failed: "Failed",
  cancelled: "Cancelled",
};

export const modeLabel: Record<TaskMode, string> = { ask: "Ask", plan: "Plan", build: "Build", full: "Full access" };
export const modeHint: Record<TaskMode, string> = {
  ask: "Read-only answer. Nothing on disk changes.",
  plan: "Writes plans and docs. No code edits.",
  build: "Full pipeline with code edits. Risky steps ask you first.",
  full: "Build without asking. Only sudo, disks, running downloads, secrets and email still ask.",
};

/** Each mode has its own text colour, so the chip and the picker read at a glance. */
export const modeTone: Record<TaskMode, string> = { ask: "text-mode-ask", plan: "text-mode-plan", build: "text-mode-build", full: "text-mode-full" };

/** Each mode has its own icon too: a question, a checklist, a hammer, a shield turned off. */
export const modeIcon: Record<TaskMode, LucideIcon> = { ask: MessageCircleQuestion, plan: ListTodo, build: Hammer, full: ShieldOff };

/** Queued or running (anything not terminal). */
export const isActive = (s: TaskStatus): boolean => !isTerminalTaskStatus(s);
