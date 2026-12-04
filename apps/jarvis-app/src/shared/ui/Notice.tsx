import type { ReactNode } from "react";
import { cx } from "../lib/cx";

/** A tonal message block. The dot carries the tone; colour is never the only signal. */
export function Notice({
  tone = "neutral",
  title,
  children,
  action,
}: {
  tone?: "neutral" | "warn" | "danger";
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={cx("rounded-lg px-4 py-3.5", tone === "danger" ? "bg-danger-soft" : "bg-surface-2")}>
      <p className="flex items-center gap-2 text-sm font-medium">
        {tone !== "neutral" ? <span aria-hidden="true" className={cx("size-1.5 shrink-0 rounded-full", tone === "danger" ? "bg-danger" : "bg-ochre")} /> : null}
        {title}
      </p>
      {children ? <div className="mt-1 text-sm text-muted">{children}</div> : null}
      {action ? <div className="mt-3 flex flex-wrap gap-2">{action}</div> : null}
    </div>
  );
}
