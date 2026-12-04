import type { Risk, TaskMode, TaskStatus } from "../lib/types";
import { cx } from "../lib/cx";
import { Spinner } from "./ui";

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

export const isActive = (s: TaskStatus) => s === "queued" || s === "running" || s === "waiting_approval";

/** 16px status glyph. Shape carries the meaning; color only reinforces it. */
export function StatusGlyph({ status, className }: { status: TaskStatus; className?: string }) {
  const c = cx("size-4 shrink-0", className);
  switch (status) {
    case "running":
      return <Spinner className={cx(c, "text-accent")} />;
    case "queued":
      return (
        <svg viewBox="0 0 16 16" className={cx(c, "text-subtle")} aria-hidden="true">
          <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="2.5 2.2" />
        </svg>
      );
    case "waiting_approval":
      return (
        <svg viewBox="0 0 16 16" className={cx(c, "text-warn")} aria-hidden="true">
          <circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <path d="M8 4.75v3.75" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="8" cy="11" r="0.95" fill="currentColor" />
        </svg>
      );
    case "succeeded":
      return (
        <svg viewBox="0 0 16 16" className={cx(c, "text-ok")} aria-hidden="true">
          <circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <path d="M5.4 8.2l1.8 1.8 3.4-3.6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "failed":
      return (
        <svg viewBox="0 0 16 16" className={cx(c, "text-danger")} aria-hidden="true">
          <circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <path d="M6 6l4 4M10 6l-4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case "cancelled":
      return (
        <svg viewBox="0 0 16 16" className={cx(c, "text-subtle")} aria-hidden="true">
          <circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <path d="M5.5 10.5l5-5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
  }
}

export function StatusPill({ status }: { status: TaskStatus }) {
  return (
    <span
      className={cx(
        "inline-flex h-6 items-center gap-1.5 rounded-full border px-2 text-xs font-medium",
        status === "waiting_approval" ? "border-warn/40 text-fg" : "border-line text-muted",
      )}
    >
      <StatusGlyph status={status} className="size-3.5" />
      {statusLabel[status]}
    </span>
  );
}

export const riskLabel: Record<Risk, string> = { low: "Low risk", medium: "Medium risk", high: "High risk" };

export function RiskTag({ risk }: { risk: Risk }) {
  return (
    <span
      className={cx(
        "inline-flex h-5 items-center gap-1.5 rounded-sm px-1.5 text-xs font-medium",
        risk === "high" && "bg-danger text-white",
        risk === "medium" && "bg-warn-soft text-fg",
        risk === "low" && "bg-surface-2 text-muted",
      )}
    >
      {risk !== "high" ? (
        <span aria-hidden="true" className={cx("size-1.5 rounded-full", risk === "medium" ? "bg-warn" : "bg-subtle")} />
      ) : null}
      {riskLabel[risk]}
    </span>
  );
}
