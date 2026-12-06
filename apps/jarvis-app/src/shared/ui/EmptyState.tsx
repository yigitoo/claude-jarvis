import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cx } from "../lib/cx";

/**
 * What a screen shows before it has anything: an icon on a soft tile with a faint halo, one
 * line that names the state, one that says what will appear here, and the button that makes
 * the first one. Never a terminal command: if the app can do it, the button does it.
 */
export function EmptyState({ title, children, action, icon: Icon, compact }: { title: string; children?: ReactNode; action?: ReactNode; icon?: LucideIcon; compact?: boolean }) {
  return (
    <div className={cx("jv-empty flex flex-col items-center text-center", compact ? "gap-2 py-8" : "gap-3 py-16 wide:py-20")}>
      {Icon ? (
        <div className="relative mb-2" aria-hidden="true">
          <div className="absolute -inset-5 rounded-full bg-[radial-gradient(closest-side,var(--color-surface-2),transparent)]" />
          <div className="relative flex size-14 items-center justify-center rounded-lg bg-surface-2 ring-1 ring-line-strong/60 shadow-[inset_0_1px_0_0_rgb(255_255_255/0.06)]">
            <Icon className="size-6 text-muted" strokeWidth={1.5} />
          </div>
        </div>
      ) : null}
      <p className="text-base font-semibold tracking-tight text-fg">{title}</p>
      {children ? <div className="max-w-[42ch] text-sm leading-relaxed text-muted text-pretty">{children}</div> : null}
      {action ? <div className="mt-3 flex flex-wrap items-center justify-center gap-2">{action}</div> : null}
    </div>
  );
}
