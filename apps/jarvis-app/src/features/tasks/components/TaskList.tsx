import { useMemo, useState, type ReactNode } from "react";
import { Archive, ChevronDown, ChevronRight, Clock, Pin, type LucideIcon } from "lucide-react";
import { useNow } from "../../../shared/hooks/useNow";
import { cx } from "../../../shared/lib/cx";
import { readJson, writeJson } from "../../../shared/lib/storage";
import { Skeleton } from "../../../shared/ui/Skeleton";
import { useTaskList } from "../hooks/useTasks";
import { Link } from "wouter";
import { groupThreads, type Thread } from "../threads";
import { SidebarTaskRow } from "./SidebarTaskRow";

const RELATIVE_TIME_TICK_MS = 30_000;
const SKELETON_ROWS = 5;
const SECTIONS_KEY = "jarvis.sidebar.closedSections";

/** Section open/closed and thread fold state, remembered on this device. */
function usePersistedSet(key: string) {
  const [set, setSet] = useState(() => new Set(readJson<string[]>(key, [])));
  const toggle = (id: string) =>
    setSet((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      writeJson(key, [...next]);
      return next;
    });
  return [set, toggle] as const;
}

function Section({ id, title, icon: Icon, count, closed, onToggle, children }: { id: string; title: string; icon: LucideIcon; count?: number; closed: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <section aria-labelledby={`${id}-heading`} className="flex flex-col">
      <h2 id={`${id}-heading`} className="px-1">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={!closed}
          className="pressable group flex min-h-9 w-full items-center gap-1.5 rounded-md px-2 text-xs font-medium text-subtle hover:text-muted pointer-fine:min-h-7"
        >
          <Icon className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          {title}
          {count !== undefined ? <span className="font-mono text-[11px] tabular-nums opacity-70">{count}</span> : null}
          <ChevronDown className={cx("size-3.5 opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100", closed && "-rotate-90 opacity-100")} strokeWidth={2} aria-hidden="true" />
        </button>
      </h2>
      {closed ? null : <div className="mt-0.5 flex flex-col gap-0.5">{children}</div>}
    </section>
  );
}

/**
 * The conversation history in the sidebar and the phone drawer: pinned first, then recent
 * conversations, one row each (it opens the newest turn). Archived ones live in
 * Settings, a link away at the end.
 */
export function TaskList({ workspaceId, onNavigate }: { workspaceId: string | null; onNavigate?: () => void }) {
  const tasks = useTaskList(workspaceId);
  const now = useNow(RELATIVE_TIME_TICK_MS);
  const [closed, toggleSection] = usePersistedSet(SECTIONS_KEY);

  const threads = useMemo(() => groupThreads(tasks.data?.items ?? []), [tasks.data]);
  const pinned = threads.filter((t) => t.root.pinned);
  const recent = threads.filter((t) => !t.root.pinned);

  // One row per conversation; it opens the newest turn, where the earlier ones read above it.
  const renderThread = (th: Thread) => {
    const latest = th.children[th.children.length - 1] ?? th.root;
    return <SidebarTaskRow key={th.root.id} task={th.root} latest={latest} memberIds={[th.root.id, ...th.children.map((c) => c.id)]} now={now} onNavigate={onNavigate} />;
  };

  return (
    <div className="flex flex-col gap-4">
      {pinned.length ? (
        <Section id="pinned" title="Pinned" icon={Pin} closed={closed.has("pinned")} onToggle={() => toggleSection("pinned")}>
          {pinned.map(renderThread)}
        </Section>
      ) : null}

      <Section id="recents" title="Recents" icon={Clock} count={tasks.isSuccess ? recent.length : undefined} closed={closed.has("recents")} onToggle={() => toggleSection("recents")}>
        {tasks.isError ? (
          <p className="px-3 py-2 text-xs text-danger-text">
            Couldn't load chats.{" "}
            <button type="button" className="underline" onClick={() => void tasks.refetch()}>
              Try again
            </button>
          </p>
        ) : null}
        {tasks.isPending && workspaceId ? (
          <div aria-hidden="true" className="flex flex-col gap-3.5 px-3 py-2">
            {Array.from({ length: SKELETON_ROWS }, (_, i) => (
              <Skeleton key={i} className={cx("h-3.5", i % 2 ? "w-2/3" : "w-4/5")} />
            ))}
          </div>
        ) : null}
        {tasks.isSuccess && recent.length === 0 ? <p className="px-3 py-1.5 text-xs text-subtle">{pinned.length ? "Everything here is pinned." : "No chats here yet."}</p> : null}
        {recent.map(renderThread)}
      </Section>

      <Link href="/settings/archived" onClick={onNavigate} className="pressable mx-1 flex min-h-9 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-subtle hover:text-muted pointer-fine:min-h-7">
        <Archive className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        Archived
        <ChevronRight className="size-3.5" strokeWidth={2} aria-hidden="true" />
      </Link>
    </div>
  );
}
