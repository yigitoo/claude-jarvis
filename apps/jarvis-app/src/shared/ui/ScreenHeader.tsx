import type { ReactNode } from "react";
import { Link } from "wouter";
import { ChevronLeft } from "lucide-react";

/**
 * Header for main-pane screens. Back shows only on phones (no sidebar), and not on
 * top-level screens, which the tab bar already reaches (backHref={null}).
 */
export function ScreenHeader({ title, subtitle, actions, backHref = "/" }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; backHref?: string | null }) {
  return (
    <header data-tauri-drag-region className={`flex min-h-14 shrink-0 items-center gap-1 border-b border-line wide:px-6 shell:min-h-(--titlebar-h) ${backHref ? "px-2" : "px-4"}`}>
      {backHref ? (
        <Link
          href={backHref}
          aria-label="Back"
          className="pressable -ml-0.5 inline-flex size-11 shrink-0 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-fg wide:hidden"
        >
          <ChevronLeft className="size-6" strokeWidth={1.75} aria-hidden="true" />
        </Link>
      ) : null}
      <div className="min-w-0 flex-1 py-2">
        <h1 className="truncate text-base font-semibold tracking-tight outline-none wide:text-lg">{title}</h1>
        {subtitle ? <div className="truncate text-xs text-muted">{subtitle}</div> : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-1 pr-1">{actions}</div> : null}
    </header>
  );
}
