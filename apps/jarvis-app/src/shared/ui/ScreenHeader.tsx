import type { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { ChevronLeft, Menu } from "lucide-react";
import { cx } from "../lib/cx";
import { canMorph, closeTask } from "../lib/viewTransition";
import { canGoBack } from "../lib/history";
import { openNavDrawer } from "../lib/navDrawer";
import { useHeaderAccessory, useHeaderSearch } from "./HeaderAccessory";

const roundButton = "pressable inline-flex size-11 shrink-0 items-center justify-center rounded-full text-fg hover:bg-surface-2 wide:hidden";

/**
 * Header for every main-pane screen. Phone: a round leading button (back, or the menu on
 * top-level screens), the title centred, actions at the trailing edge. Desktop: the sidebar
 * does navigation, so the title sits left and only the actions remain.
 */
export function ScreenHeader({
  title,
  subtitle,
  icon,
  actions,
  backHref = "/",
  morphTaskId,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  /** A small tile before the title (status, artifact kind). */
  icon?: ReactNode;
  actions?: ReactNode;
  /** null = a top-level screen: the menu instead of back, and the app's header accessory. */
  backHref?: string | null;
  /** The task this header belongs to: its title morphs to and from that task's row. */
  morphTaskId?: string;
}) {
  const [, navigate] = useLocation();
  const accessory = useHeaderAccessory();
  const search = useHeaderSearch();
  const topLevel = backHref === null;
  return (
    <header data-tauri-drag-region className="grid min-h-14 shrink-0 grid-cols-[1fr_minmax(0,auto)_1fr] items-center gap-2 px-2 wide:flex wide:px-6 shell:min-h-(--titlebar-h)">
      <div className="flex items-center">
        {topLevel ? (
          <button type="button" aria-label="Menu" onClick={openNavDrawer} className={roundButton}>
            <Menu className="size-5.5" strokeWidth={1.75} aria-hidden="true" />
          </button>
        ) : (
          <Link
            href={backHref}
            aria-label="Back"
            className={roundButton}
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.button !== 0) return;
              e.preventDefault();
              // Back is the previous screen, as in a browser; the parent path only without history.
              const go = () => (canGoBack() ? window.history.back() : navigate(backHref));
              if (morphTaskId && canMorph()) closeTask(go, morphTaskId);
              else go();
            }}
          >
            <ChevronLeft className="size-6" strokeWidth={1.75} aria-hidden="true" />
          </Link>
        )}
      </div>
      <div className={cx("flex min-w-0 items-center justify-center gap-2.5 py-2 wide:flex-1 wide:justify-start")}>
        {icon}
        <div className="min-w-0 text-center wide:text-left">
          <h1 data-vt-header-title={morphTaskId ? "" : undefined} className="truncate text-base font-semibold tracking-tight outline-none wide:text-lg">
            {title}
          </h1>
          {subtitle ? <div className="truncate text-xs text-muted">{subtitle}</div> : null}
        </div>
      </div>
      <div className="flex shrink-0 items-center justify-end gap-1">
        {actions}
        {search ? <span className="wide:hidden">{search}</span> : null}
        {topLevel ? <span className="wide:hidden">{accessory}</span> : null}
      </div>
    </header>
  );
}
