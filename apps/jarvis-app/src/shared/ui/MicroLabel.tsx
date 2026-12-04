import type { ReactNode } from "react";
import { cx } from "../lib/cx";

/** A fine instrument label (11px mono, wide tracking, low contrast) with an optional action. */
export function MicroLabel({ children, id, action, className }: { children: ReactNode; id?: string; action?: ReactNode; className?: string }) {
  return (
    <div className={cx("flex min-h-8 items-center justify-between gap-3", className)}>
      <h2 id={id} className="micro-label">
        {children}
      </h2>
      {action}
    </div>
  );
}
