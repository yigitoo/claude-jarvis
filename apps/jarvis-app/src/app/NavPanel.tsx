import { Link, useLocation } from "wouter";
import { Plus } from "lucide-react";
import { cx } from "../shared/lib/cx";
import { isCurrent, navItems, secondaryNavItems, type NavItem } from "../shared/lib/nav";
import { DotMark } from "../shared/ui/DotMark";
import { ApprovalsButton } from "../features/approvals/components/ApprovalsButton";
import { DeviceStatus, useDeviceName } from "../features/computer/components/DeviceStatus";
import { useSettings } from "../features/settings/store";
import { TaskList } from "../features/tasks/components/TaskList";

function NavRow({ item, location, onNavigate }: { item: NavItem; location: string; onNavigate?: () => void }) {
  const current = isCurrent(item.href, location);
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={current ? "page" : undefined}
      className={cx("pressable flex min-h-12 items-center gap-3 rounded-md px-3 text-sm hover:bg-surface-2 pointer-fine:min-h-9", current ? "bg-surface-2 font-medium text-fg" : "text-muted")}
    >
      <item.icon className="size-4.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      {item.label}
    </Link>
  );
}

/**
 * The navigation: device, new chat, the four places, the conversation history, then the
 * secondary places. The phone's drawer and the desktop sidebar render the same panel.
 */
export function NavPanel({ onNavigate }: { onNavigate?: () => void }) {
  const [location] = useLocation();
  const { workspaceId } = useSettings();
  const name = useDeviceName();
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div data-tauri-drag-region className="flex h-16 shrink-0 items-center gap-3 px-4 shell:h-(--titlebar-h) mac:pl-(--traffic-lights-w)">
        <DotMark live className="size-6 shrink-0 mac:hidden" />
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm font-semibold">{name}</span>
          <DeviceStatus />
        </div>
        <span className="hidden wide:inline-flex">
          <ApprovalsButton />
        </span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        <Link
          href="/"
          onClick={onNavigate}
          className="pressable mb-3 flex h-11 items-center gap-2.5 rounded-full bg-primary px-4 text-sm font-medium text-primary-fg hover:opacity-90 pointer-fine:h-9"
        >
          <Plus className="size-4.5" strokeWidth={2} aria-hidden="true" />
          New chat
        </Link>
        <nav aria-label="Places" className="flex flex-col">
          {navItems.slice(1).map((n) => (
            <NavRow key={n.href} item={n} location={location} onNavigate={onNavigate} />
          ))}
        </nav>
        <div className="mt-5">
          <TaskList workspaceId={workspaceId} onNavigate={onNavigate} />
        </div>
      </div>
      <nav aria-label="More" className="flex shrink-0 flex-col border-t border-line p-2">
        {secondaryNavItems.map((n) => (
          <NavRow key={n.href} item={n} location={location} onNavigate={onNavigate} />
        ))}
      </nav>
    </div>
  );
}
