import { useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { ArrowLeft, ChevronLeft, Search } from "lucide-react";
import { cx } from "../lib/cx";
import { canMorph, closeTask } from "../lib/viewTransition";
import { canGoBack } from "../lib/history";
import { openNavDrawer } from "../lib/navDrawer";
import { useHeaderAccessory, useHeaderSearch } from "./HeaderAccessory";
import { SearchField } from "./SearchField";

/** A screen's own search: a field beside the title on desktop, a search button that opens into the header on phones. */
export interface HeaderFind {
  label: string;
  placeholder: string;
  value: string;
  onChange: (q: string) => void;
  busy?: boolean;
}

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
  find,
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
  find?: HeaderFind;
}) {
  const [, navigate] = useLocation();
  const accessory = useHeaderAccessory();
  const search = useHeaderSearch();
  const topLevel = backHref === null;
  // Open while there is a query, so coming back to the screen keeps the search on show.
  const [searchOpen, setSearchOpen] = useState(() => !!find?.value);
  const searching = !!find && searchOpen;
  const closeSearch = () => {
    find?.onChange("");
    setSearchOpen(false);
  };
  return (
    <>
    {searching ? (
      <div className="flex min-h-14 shrink-0 items-center gap-2 px-2 wide:hidden">
        <button type="button" aria-label="Close search" onClick={closeSearch} className={roundButton}>
          <ArrowLeft className="size-5.5" strokeWidth={1.75} aria-hidden="true" />
        </button>
        <div className="jv-search-in min-w-0 flex-1 origin-right">
          <SearchField
            label={find.label}
            placeholder={find.placeholder}
            value={find.value}
            onChange={find.onChange}
            busy={find.busy}
            autoFocus
            onKeyDown={(e) => {
              if (e.key === "Escape") closeSearch();
            }}
          />
        </div>
      </div>
    ) : null}
    <header data-tauri-drag-region className={cx(searching ? "hidden" : "grid", "min-h-14 shrink-0 grid-cols-[1fr_minmax(0,auto)_1fr] items-center gap-2 px-2 wide:flex wide:min-h-16 wide:page-x wide:pt-5 wide:pb-1 shell:min-h-[calc(var(--titlebar-h)+2.5rem)] shell:pt-10 shell:pb-2 [.sidebar-collapsed_&]:wide:pl-[max(3.5rem,calc((100%-var(--page-w,46rem))/2+2rem))] [.sidebar-collapsed_&]:mac:pl-[max(calc(var(--traffic-lights-w)+2.75rem),calc((100%-var(--page-w,46rem))/2+2rem))]")}>
      <div className="flex items-center wide:hidden">
        {topLevel ? (
          <button type="button" aria-label="Menu" onClick={openNavDrawer} className={roundButton}>
            <svg viewBox="0 0 24 24" className="size-5.5" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" aria-hidden="true">
              <path d="M4.5 9h15M4.5 15h15" />
            </svg>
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
          <h1 data-vt-header-title={morphTaskId ? "" : undefined} className="truncate text-base font-semibold tracking-tight outline-none wide:font-display wide:text-2xl">
            {title}
          </h1>
          {subtitle ? <div className="truncate text-xs text-muted">{subtitle}</div> : null}
        </div>
      </div>
      <div className="flex shrink-0 items-center justify-end gap-1">
        {find ? (
          <>
            <div className="hidden w-64 wide:block">
              <SearchField label={find.label} placeholder={find.placeholder} value={find.value} onChange={find.onChange} busy={find.busy} />
            </div>
            <button type="button" aria-label={find.label} onClick={() => setSearchOpen(true)} className={roundButton}>
              <Search className="size-5" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </>
        ) : null}
        {actions}
        {search && !find ? <span className="wide:hidden">{search}</span> : null}
        {topLevel ? <span className="wide:hidden">{accessory}</span> : null}
      </div>
    </header>
    </>
  );
}
