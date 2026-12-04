import { useEffect, useRef, useState } from "react";
import { Link, Route, Switch, useLocation, useRoute } from "wouter";
import { BookOpen, Settings as SettingsIcon, ShieldAlert } from "lucide-react";
import { useApprovalsState, useHealth } from "../lib/queries";
import { pendingApprovals } from "../lib/approvals";
import { useStreamStatus } from "../lib/live";
import { credentials } from "../lib/auth";
import { cx } from "../lib/cx";
import { Mark } from "../components/Mark";
import { IconButton } from "../components/ui";
import { ApprovalsSheet } from "../components/ApprovalsSheet";
import { HomeColumn } from "./Home";
import { TaskDetailScreen } from "./TaskDetail";
import { SettingsScreen } from "./Settings";
import { BrainScreen, BrainPageScreen } from "./Brain";

function ConnectionLabel() {
  const status = useStreamStatus();
  const health = useHealth();
  const name = health.data?.name ?? credentials.get()?.computerName ?? "Computer";
  const tone = status === "live" ? "bg-ok" : status === "reconnecting" || status === "connecting" ? "bg-warn" : "bg-subtle";
  const text = status === "live" ? "Live" : status === "connecting" ? "Connecting" : status === "reconnecting" ? "Reconnecting" : "Offline";
  return (
    <Link href="/settings" className="group flex min-w-0 items-center gap-2.5 rounded-md py-1 pr-2">
      <Mark className="size-7 shrink-0" />
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="truncate text-sm font-semibold">{name}</span>
        <span className="flex items-center gap-1.5 text-xs text-muted">
          <span aria-hidden="true" className={cx("size-1.5 rounded-full", tone)} />
          <span role="status" aria-live="polite">{text}</span>
        </span>
      </span>
    </Link>
  );
}

export function ApprovalsButton({ onOpen }: { onOpen: () => void }) {
  const { data } = useApprovalsState();
  const pending = data ? pendingApprovals(data) : [];
  const high = pending.some((a) => a.risk === "high");
  const n = pending.length;
  return (
    <IconButton label={n ? `Approvals, ${n} waiting` : "Approvals, none waiting"} onClick={onOpen}>
      <ShieldAlert className="size-5 pointer-fine:size-4.5" strokeWidth={1.75} />
      {n > 0 ? (
        <span
          aria-hidden="true"
          className={cx(
            "absolute top-1.5 right-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[11px] font-semibold tabular-nums pointer-fine:top-0 pointer-fine:-right-1",
            high ? "bg-danger text-white" : "bg-primary text-primary-fg",
          )}
        >
          {n}
        </span>
      ) : null}
    </IconButton>
  );
}

function TopBar({ onApprovals }: { onApprovals: () => void }) {
  const [location] = useLocation();
  return (
    <header className="flex h-14 shrink-0 items-center gap-1 px-3 lg:px-4">
      <ConnectionLabel />
      <nav aria-label="Main" className="ml-auto flex items-center gap-0.5">
        <Link href="/brain" asChild>
          <a
            aria-label="Brain"
            title="Brain"
            aria-current={location.startsWith("/brain") ? "page" : undefined}
            className="pressable inline-flex size-11 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-fg aria-[current=page]:text-fg pointer-fine:size-8"
          >
            <BookOpen className="size-5 pointer-fine:size-4.5" strokeWidth={1.75} />
          </a>
        </Link>
        <ApprovalsButton onOpen={onApprovals} />
        <Link href="/settings" asChild>
          <a
            aria-label="Settings"
            title="Settings"
            aria-current={location === "/settings" ? "page" : undefined}
            className="pressable inline-flex size-11 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-fg aria-[current=page]:text-fg pointer-fine:size-8"
          >
            <SettingsIcon className="size-5 pointer-fine:size-4.5" strokeWidth={1.75} />
          </a>
        </Link>
      </nav>
    </header>
  );
}

function DesktopEmpty() {
  return (
    <div className="hidden h-full flex-col items-center justify-center gap-2 text-center lg:flex">
      <p className="text-sm font-medium">No task selected</p>
      <p className="max-w-xs text-sm text-muted">Pick a task on the left, or start one. Results stream in here as your computer works.</p>
    </div>
  );
}

export function Shell() {
  const [atHome] = useRoute("/");
  const [location] = useLocation();
  const [approvalsOpen, setApprovalsOpen] = useState(false);
  const mainRef = useRef<HTMLElement>(null);

  // Move focus to the new view's heading on navigation (screen readers + keyboard).
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const h = mainRef.current?.querySelector<HTMLElement>("h1");
    if (h && !atHome) {
      h.tabIndex = -1;
      h.focus({ preventScroll: true });
    }
  }, [location, atHome]);

  return (
    <div className="safe-x flex h-dvh flex-col overflow-hidden lg:flex-row">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2">
        Skip to content
      </a>
      {/* Left column: home on mobile, persistent sidebar on desktop. */}
      <aside
        aria-label="Command"
        className={cx(
          "safe-top min-h-0 flex-col lg:flex lg:w-[400px] lg:shrink-0 lg:border-r lg:border-line xl:w-[440px]",
          atHome ? "flex flex-1 lg:flex-none" : "hidden",
        )}
      >
        <TopBar onApprovals={() => setApprovalsOpen(true)} />
        <HomeColumn onOpenApprovals={() => setApprovalsOpen(true)} />
      </aside>

      <main
        id="main"
        ref={mainRef}
        className={cx("safe-top min-h-0 min-w-0 flex-1 flex-col bg-bg lg:flex", atHome ? "hidden lg:flex" : "flex")}
      >
        <Switch>
          <Route path="/t/:id">{(p) => <TaskDetailScreen key={p.id} id={p.id} onOpenApprovals={() => setApprovalsOpen(true)} />}</Route>
          <Route path="/settings">
            <SettingsScreen />
          </Route>
          <Route path="/brain">
            <BrainScreen />
          </Route>
          <Route path="/brain/:slug">{(p) => <BrainPageScreen key={p.slug} slug={decodeURIComponent(p.slug)} />}</Route>
          <Route>
            <DesktopEmpty />
          </Route>
        </Switch>
      </main>

      <ApprovalsSheet open={approvalsOpen} onClose={() => setApprovalsOpen(false)} />
    </div>
  );
}
