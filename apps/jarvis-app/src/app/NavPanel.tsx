import { Link, useLocation } from "wouter";
import { useState } from "react";
import { Ellipsis, PanelLeftClose, Pin, PinOff, Plus, Search, Settings, X } from "lucide-react";
import { cx } from "../shared/lib/cx";
import { isCurrent, splitSidebar, type NavItem } from "../shared/lib/nav";
import { toggleSidebar } from "../shared/lib/sidebar";
import { closeNavDrawer } from "../shared/lib/navDrawer";
import { JarvisMark } from "../shared/ui/JarvisMark";
import { Popover } from "../shared/ui/Popover";
import { ApprovalsButton } from "../features/approvals/components/ApprovalsButton";
import { openPalette } from "../features/palette/paletteStore";
import { updateSettings, useSettings } from "../features/settings/store";
import { TaskList } from "../features/tasks/components/TaskList";
import { PlanUsageMeters } from "../features/usage/PlanUsageMeters";

const rowClass = (current: boolean) =>
  cx(
    "pressable flex min-h-11 items-center gap-3 rounded-md px-3 text-sm pointer-fine:min-h-8",
    current ? "bg-surface-2 font-medium text-fg" : "text-fg/80 hover:bg-surface-2/45 hover:text-fg",
  );
const iconClass = "size-4.5 shrink-0 pointer-fine:size-4";
const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

function NavRow({ item, location, onNavigate, pinned, onPin }: { item: NavItem; location: string; onNavigate?: () => void; pinned: boolean; onPin: () => void }) {
  const current = isCurrent(item.href, location);
  const PinIcon = pinned ? PinOff : Pin;
  return (
    <div className="group relative">
      <Link href={item.href} onClick={onNavigate} aria-current={current ? "page" : undefined} className={cx(rowClass(current), "pr-11 pointer-fine:pr-9")}>
        <item.icon className={cx(iconClass, current ? "text-fg" : "text-muted")} strokeWidth={1.75} aria-hidden="true" />
        {item.label}
      </Link>
      <button
        type="button"
        onClick={onPin}
        aria-label={pinned ? `Unpin ${item.label}` : `Pin ${item.label}`}
        title={pinned ? "Unpin" : "Pin to sidebar"}
        className="pressable absolute top-0 right-0 inline-flex size-11 items-center justify-center rounded-md text-subtle hover:text-fg focus-visible:opacity-100 pointer-fine:size-8 pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100"
      >
        <PinIcon className="size-4 pointer-fine:size-3.5" strokeWidth={1.75} aria-hidden="true" />
      </button>
    </div>
  );
}

function Kbd({ children }: { children: string }) {
  return <kbd className="ml-auto hidden font-sans text-[11px] text-subtle pointer-fine:inline">{children}</kbd>;
}

/**
 * The navigation, shared by the desktop sidebar and the phone drawer: Jarvis and its connection,
 * New chat and Search, the places, the conversation history, Settings at the bottom. The panel
 * button folds the sidebar on desktop and closes the drawer on phones.
 */
export function NavPanel({ onNavigate, drawer }: { onNavigate?: () => void; drawer?: boolean }) {
  const [location] = useLocation();
  const { workspaceId, pinnedNav } = useSettings();
  const places = splitSidebar(pinnedNav);
  const [moreAnchor, setMoreAnchor] = useState<HTMLButtonElement | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  // An unpinned place you are on shows in the list until you leave it.
  const visiting = places.more.find((n) => isCurrent(n.href, location));
  const togglePin = (href: string) => updateSettings({ pinnedNav: pinnedNav.includes(href) ? pinnedNav.filter((h) => h !== href) : [...pinnedNav, href] });
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div data-tauri-drag-region className="flex h-14 shrink-0 items-center gap-2.5 pr-2 pl-4 shell:h-(--titlebar-h) mac:pl-(--traffic-lights-w)">
        <JarvisMark live bold className="size-7 shrink-0 wide:size-5 mac:hidden" />
        <div data-tauri-drag-region className="min-w-0 flex-1" />
        <span className="hidden wide:inline-flex">
          <ApprovalsButton />
        </span>
        <button
          type="button"
          onClick={drawer ? closeNavDrawer : toggleSidebar}
          aria-label={drawer ? "Close menu" : "Hide sidebar"}
          title={drawer ? "Close menu" : `Hide sidebar (${isMac ? "⌘" : "Ctrl+"}\\)`}
          className="pressable inline-flex size-11 shrink-0 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-fg pointer-fine:size-8"
        >
          {drawer ? (
            <X className="size-4.5 pointer-fine:size-4" strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <PanelLeftClose className="size-4.5 pointer-fine:size-4" strokeWidth={1.75} aria-hidden="true" />
          )}
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pt-1 pb-4">
        <div className="flex flex-col gap-0.5">
          <Link href="/" onClick={onNavigate} className={rowClass(false)}>
            <Plus className={cx(iconClass, "text-muted")} strokeWidth={1.75} aria-hidden="true" />
            New chat
          </Link>
          <button
            type="button"
            onClick={() => {
              onNavigate?.();
              openPalette();
            }}
            className={rowClass(false)}
          >
            <Search className={cx(iconClass, "text-muted")} strokeWidth={1.75} aria-hidden="true" />
            Search
            <Kbd>{isMac ? "⌘K" : "Ctrl K"}</Kbd>
          </button>
        </div>
        <nav aria-label="Places" className="mt-3 flex flex-col gap-0.5">
          {places.pinned.map((n) => (
            <NavRow key={n.href} item={n} location={location} onNavigate={onNavigate} pinned onPin={() => togglePin(n.href)} />
          ))}
          {visiting ? <NavRow item={visiting} location={location} onNavigate={onNavigate} pinned={false} onPin={() => togglePin(visiting.href)} /> : null}
          {places.more.some((n) => n !== visiting) ? (
            <button ref={setMoreAnchor} type="button" onClick={() => setMoreOpen(!moreOpen)} aria-haspopup="menu" aria-expanded={moreOpen} className={rowClass(moreOpen)}>
              <Ellipsis className={cx(iconClass, "text-muted")} strokeWidth={1.75} aria-hidden="true" />
              More
            </button>
          ) : null}
          <Popover anchor={moreAnchor} open={moreOpen} onClose={() => setMoreOpen(false)} label="More places" side="right" className="min-w-56">
            {places.more.filter((n) => n !== visiting).map((n) => (
              <div key={n.href} className="group flex items-center rounded-md hover:bg-surface-2">
                <Link
                  href={n.href}
                  role="menuitem"
                  onClick={() => {
                    setMoreOpen(false);
                    onNavigate?.();
                  }}
                  className="pressable flex min-h-11 flex-1 items-center gap-3 rounded-md px-3 text-sm outline-none focus-visible:bg-surface-2 pointer-fine:min-h-8"
                >
                  <n.icon className={cx(iconClass, "text-muted")} strokeWidth={1.75} aria-hidden="true" />
                  {n.label}
                </Link>
                <button
                  type="button"
                  onClick={() => togglePin(n.href)}
                  aria-label={`Pin ${n.label}`}
                  title="Pin to sidebar"
                  className="pressable inline-flex size-11 shrink-0 items-center justify-center rounded-md text-subtle hover:text-fg focus-visible:opacity-100 pointer-fine:size-8 pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100"
                >
                  <Pin className="size-4 pointer-fine:size-3.5" strokeWidth={1.75} aria-hidden="true" />
                </button>
              </div>
            ))}
          </Popover>
        </nav>
        <div className="mt-6">
          <TaskList workspaceId={workspaceId} onNavigate={onNavigate} />
        </div>
      </div>

      <div className="shrink-0 border-t border-line/70 p-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))]">
        <Link href="/settings/usage" onClick={onNavigate} aria-label="Plan usage" className="pressable mb-1 block rounded-md px-3 py-2.5 hover:bg-surface-2/45 empty:hidden">
          <PlanUsageMeters dense />
        </Link>
        <Link href="/settings" onClick={onNavigate} aria-current={isCurrent("/settings", location) ? "page" : undefined} className={rowClass(isCurrent("/settings", location))}>
          <Settings className={cx(iconClass, "text-muted")} strokeWidth={1.75} aria-hidden="true" />
          Settings
        </Link>
      </div>
    </div>
  );
}
