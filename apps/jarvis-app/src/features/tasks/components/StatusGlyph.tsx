import type { TaskStatus } from "@superskill/protocol";
import { cx } from "../../../shared/lib/cx";
import { Loader } from "../../../shared/ui/Loader";

/** 16px status glyph. Shape carries the meaning; colour only for live (signal) and failure. */
export function StatusGlyph({ status, className }: { status: TaskStatus; className?: string }) {
  const c = cx("size-4 shrink-0", className);
  switch (status) {
    case "running":
      return <Loader className={cx(c, "text-signal")} />;
    case "queued":
      return (
        <svg viewBox="0 0 16 16" className={cx(c, "text-subtle")} aria-hidden="true">
          <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="2.5 2.2" />
        </svg>
      );
    case "waiting_approval":
      return (
        <svg viewBox="0 0 16 16" className={cx(c, "text-signal")} aria-hidden="true">
          <circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <path d="M8 4.75v3.75" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="8" cy="11" r="0.95" fill="currentColor" />
        </svg>
      );
    case "succeeded":
      return (
        <svg viewBox="0 0 16 16" className={cx(c, "text-subtle")} aria-hidden="true">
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
