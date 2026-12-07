import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronDown, Clock, Ellipsis, Pin, Trash2, type LucideIcon } from "lucide-react";
import { Menu } from "../../../shared/ui/Menu";
import { useTrashProjectChats } from "../hooks/useManageTask";
import { useNow } from "../../../shared/hooks/useNow";
import { cx } from "../../../shared/lib/cx";
import { readJson, writeJson } from "../../../shared/lib/storage";
import { Skeleton } from "../../../shared/ui/Skeleton";
import { useSidebarTasks } from "../hooks/useTasks";
import { useWorkspaces } from "../../computer/hooks/useComputer";
import { applyRecentsView, recentsView } from "../recentsView";
import { RecentsFilter } from "./RecentsFilter";
import { groupThreads, type Thread } from "../threads";
import { SidebarTaskRow } from "./SidebarTaskRow";

const RELATIVE_TIME_TICK_MS = 30_000;
const SKELETON_ROWS = 5;
const PAGE = 30;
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

function Section({ id, title, icon: Icon, count, closed, onToggle, action, children }: { id: string; title: string; icon: LucideIcon; count?: number; closed: boolean; onToggle: () => void; action?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={`${id}-heading`} className="flex flex-col">
      <div className="flex items-center gap-1 pr-1">
      <h2 id={`${id}-heading`} className="min-w-0 flex-1 px-1">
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
      {action}
      </div>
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
  const [limit, setLimit] = useState(PAGE);
  const tasks = useSidebarTasks(limit);
  const workspaces = useWorkspaces();
  const view = recentsView.use();
  const now = useNow(RELATIVE_TIME_TICK_MS);
  const [closed, toggleSection] = usePersistedSet(SECTIONS_KEY);
  const trashProject = useTrashProjectChats();

  const threads = useMemo(() => groupThreads(tasks.data?.items ?? []), [tasks.data]);
  const pinned = threads.filter((t) => t.root.pinned);
  const recent = threads.filter((t) => !t.root.pinned);
  const groups = useMemo(() => applyRecentsView(recent, view, { now, workspaceId, workspaces: workspaces.data ?? [] }), [recent, view, now, workspaceId, workspaces.data]);
  const shownCount = groups.reduce((n, g) => n + g.threads.length, 0);
  const more = !!tasks.data?.nextCursor;
  // Near the end of the list, the next page comes in (the sidebar scrolls; the list fills it).
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = end.current;
    if (!el || !more || tasks.isFetching) return;
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setLimit((l) => l + PAGE), { rootMargin: "200px" });
    io.observe(el);
    return () => io.disconnect();
  }, [more, tasks.isFetching]);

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

      <Section id="recents" title="Recents" icon={Clock} count={tasks.isSuccess ? shownCount : undefined} closed={closed.has("recents")} onToggle={() => toggleSection("recents")} action={<RecentsFilter />}>
        {tasks.isError ? (
          <p className="px-3 py-2 text-xs text-danger-text">
            Couldn't load chats.{" "}
            <button type="button" className="underline" onClick={() => void tasks.refetch()}>
              Try again
            </button>
          </p>
        ) : null}
        {tasks.isPending ? (
          <div aria-hidden="true" className="flex flex-col gap-3.5 px-3 py-2">
            {Array.from({ length: SKELETON_ROWS }, (_, i) => (
              <Skeleton key={i} className={cx("h-3.5", i % 2 ? "w-2/3" : "w-4/5")} />
            ))}
          </div>
        ) : null}
        {tasks.isSuccess && shownCount === 0 ? <p className="px-3 py-1.5 text-xs text-subtle">{recent.length ? "No chats match this filter." : pinned.length ? "Everything here is pinned." : "No chats yet."}</p> : null}
        {groups.map((g) =>
          g.title === null ? (
            g.threads.map(renderThread)
          ) : (
            <div key={g.workspaceId ?? g.title} className="group/proj flex flex-col gap-0.5">
              <div className="mt-2 flex min-h-7 items-center gap-1 pr-1 pl-3 first:mt-0">
                <h3 className="min-w-0 flex-1 truncate text-[11px] font-medium text-subtle">{g.title}</h3>
                {g.workspaceId ? (
                  <Menu
                    label={`More for ${g.title}`}
                    placement="down"
                    triggerClassName="pressable inline-flex size-9 items-center justify-center rounded-md text-subtle hover:bg-surface-2 hover:text-fg focus-visible:opacity-100 aria-expanded:opacity-100 pointer-fine:size-6 pointer-fine:opacity-0 pointer-fine:group-hover/proj:opacity-100"
                    trigger={<Ellipsis className="size-4 pointer-fine:size-3.5" strokeWidth={1.75} aria-hidden="true" />}
                    items={[{ label: "Delete all chats", hint: "Kept in Archived for 2 days", icon: Trash2, tone: "danger", onSelect: () => trashProject(g.workspaceId!, g.title ?? "this project", g.threads.length) }]}
                  />
                ) : null}
              </div>
              {g.threads.map(renderThread)}
            </div>
          ),
        )}
        {more ? <div ref={end} aria-hidden="true" className="h-6" /> : null}
      </Section>

    </div>
  );
}
