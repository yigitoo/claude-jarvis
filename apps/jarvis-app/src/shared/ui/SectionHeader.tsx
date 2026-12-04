import type { ReactNode } from "react";
import { cx } from "../lib/cx";

/**
 * A sentence-case section header with an optional tabular count and a trailing action.
 * Counts say how much is in the group before the eye reaches it ("Needs you 2").
 */
export function SectionHeader({
  children,
  id,
  count,
  action,
  className,
}: {
  children: ReactNode;
  id?: string;
  count?: number;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx("flex min-h-9 items-center justify-between gap-3", className)}>
      <h2 id={id} className="flex items-baseline gap-2 text-sm font-semibold text-fg">
        {children}
        {count !== undefined ? <span className="font-mono text-xs font-normal text-subtle tabular-nums">{count}</span> : null}
      </h2>
      {action}
    </div>
  );
}
