import type { ReactNode } from "react";
import { cx } from "../lib/cx";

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
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cx(
        "rounded-lg border px-4 py-3",
        tone === "neutral" && "border-line bg-surface",
        tone === "warn" && "border-signal/30 bg-signal-soft",
        tone === "danger" && "border-danger/30 bg-danger-soft",
      )}
    >
      <p className="text-sm font-medium">{title}</p>
      {children ? <div className="mt-1 text-sm text-muted">{children}</div> : null}
      {action ? <div className="mt-3 flex flex-wrap gap-2">{action}</div> : null}
    </div>
  );
}
