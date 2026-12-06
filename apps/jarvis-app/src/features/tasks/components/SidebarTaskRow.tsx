import { useState, type MouseEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useLocation, useRoute } from "wouter";
import { Archive, ArchiveRestore, ChevronDown, Ellipsis, Pencil, Pin, PinOff, Trash2 } from "lucide-react";
import type { Task } from "@superskill/protocol";
import { cx } from "../../../shared/lib/cx";
import { shortAgo } from "../../../shared/lib/format";
import { canMorph, openTask } from "../../../shared/lib/viewTransition";
import { api } from "../../../shared/api";
import { queryKeys } from "../../../shared/api/queryKeys";
import { InlineRename } from "../../../shared/ui/InlineRename";
import { Menu, type MenuItem } from "../../../shared/ui/Menu";
import { askDeleteTask } from "../deleteStore";
import { useManageTask } from "../hooks/useManageTask";
import { isActive, statusLabel } from "../labels";

/** Only states that ask for attention get a mark; a finished task stays quiet. */
function StateMark({ task }: { task: Task }) {
  const s = task.status;
  if (s === "running" || s === "queued")
    return (
      <span className="relative flex size-2 shrink-0" title={statusLabel[s]}>
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-signal opacity-50 motion-reduce:animate-none" />
        <span className="relative inline-flex size-2 rounded-full bg-signal" />
        <span className="sr-only">{statusLabel[s]}</span>
      </span>
    );
  if (s === "waiting_approval" || s === "failed")
    return (
      <span className={cx("size-2 shrink-0 rounded-full", s === "failed" ? "bg-danger" : "bg-ochre")} title={statusLabel[s]}>
        <span className="sr-only">{statusLabel[s]}</span>
      </span>
    );
  return null;
}

/**
 * One conversation in the sidebar, on one line: title, a mark when it needs attention, and the
 * time, which gives way to a "..." menu (pin, rename, archive, delete) on hover. A thread's
 * follow-ups sit under it, indented; its chevron folds them.
 */
export function SidebarTaskRow({
  task,
  now,
  onNavigate,
  child,
  folded,
  onToggleFold,
  followUps = 0,
  latest,
  memberIds,
}: {
  task: Task;
  now: number;
  onNavigate?: () => void;
  /** A follow-up shown under its thread. */
  child?: boolean;
  /** Set on a thread with follow-ups. */
  folded?: boolean;
  onToggleFold?: () => void;
  followUps?: number;
  /** A conversation's newest turn: the row opens it, so the earlier turns read above it. */
  latest?: Task;
  /** Every turn of the conversation: the row is selected while you are on any of them. */
  memberIds?: readonly string[];
}) {
  const [, params] = useRoute("/t/:id");
  const [, navigate] = useLocation();
  const qc = useQueryClient();
  const manage = useManageTask();
  const [renaming, setRenaming] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const target = latest ?? task;
  const selected = params?.id === task.id || (!!params?.id && !!memberIds?.includes(params.id));
  const live = isActive(target.status);
  const members = memberIds ?? [task.id];
  /** Deleting takes every turn: refuse while any of them runs (the newest one is what shows). */
  const anyLive = live || isActive(task.status);
  const href = `/t/${target.id}`;

  const prefetch = () => void qc.prefetchQuery({ queryKey: queryKeys.task(target.id), queryFn: () => api.getTask(target.id), staleTime: 10_000 });
  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    onNavigate?.();
    if (selected || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0 || !canMorph()) return;
    e.preventDefault();
    openTask(() => navigate(href), target.id);
  };

  const items: MenuItem[] = task.archivedAt
    ? [
        { label: "Restore", icon: ArchiveRestore, onSelect: () => manage.unarchive(task) },
        { label: "Delete", icon: Trash2, tone: "danger", disabled: anyLive, onSelect: () => askDeleteTask(task, members) },
      ]
    : [
        { label: task.pinned ? "Unpin" : "Pin", icon: task.pinned ? PinOff : Pin, onSelect: () => manage.togglePin(task) },
        { label: "Rename", icon: Pencil, onSelect: () => setRenaming(true) },
        { label: "Archive", icon: Archive, onSelect: () => manage.archive(task, members) },
        { label: "Delete", icon: Trash2, tone: "danger", disabled: anyLive, onSelect: () => askDeleteTask(task, members) },
      ];

  const rowBase = cx("group relative flex items-center rounded-md", child ? "min-h-10 pl-8 pointer-fine:min-h-8" : "min-h-11 pl-3 pointer-fine:min-h-9", selected ? "bg-surface-2" : "hover:bg-surface-2/70");

  if (renaming)
    return (
      <div className={cx(rowBase, "pr-2")}>
        <InlineRename value={task.title} label="Chat name" className="w-full text-sm" onSave={(t) => manage.rename(task, t)} onDone={() => setRenaming(false)} />
      </div>
    );

  return (
    <div className={rowBase} onContextMenu={undefined}>
      {child ? <span aria-hidden="true" className="absolute top-0 bottom-0 left-[1.15rem] w-px bg-line" /> : null}
      <Link
        href={href}
        onClick={onClick}
        onPointerDown={prefetch}
        onPointerEnter={prefetch}
        onDoubleClick={(e) => {
          e.preventDefault();
          setRenaming(true);
        }}
        aria-current={selected ? "page" : undefined}
        className="pressable flex min-w-0 flex-1 items-center gap-1.5 self-stretch pr-1 outline-none focus-visible:ring-2 focus-visible:ring-focus rounded-md"
      >
        {task.pinned && !child ? <Pin className="size-3.5 shrink-0 -rotate-45 text-subtle" strokeWidth={1.75} aria-label="Pinned" /> : null}
        <span data-vt-row-title={target.id} className={cx("truncate", child ? "text-[13px] text-muted group-hover:text-fg" : "text-sm", selected ? "font-medium text-fg" : child ? "" : "text-fg/90")}>
          {task.title}
        </span>
      </Link>
      {followUps > 0 ? (
        <button
          type="button"
          onClick={onToggleFold}
          aria-expanded={!folded}
          aria-label={folded ? `Show ${followUps} follow-up${followUps === 1 ? "" : "s"}` : "Hide follow-ups"}
          className="pressable -ml-1 mr-1 inline-flex size-6 shrink-0 items-center justify-center rounded text-subtle hover:bg-surface-3 hover:text-fg"
        >
          <ChevronDown className={cx("size-3.5 transition-transform duration-150", folded && "-rotate-90")} strokeWidth={2} aria-hidden="true" />
        </button>
      ) : null}
      <span className="flex shrink-0 items-center gap-2 pr-2">
        <StateMark task={target} />
        <span className={cx("relative flex h-7 min-w-7 items-center justify-end", menuOpen && "is-open")}>
          <time
            dateTime={live ? target.createdAt : target.updatedAt}
            className={cx("font-mono text-[11px] text-subtle tabular-nums transition-opacity pointer-fine:group-hover:opacity-0 pointer-fine:group-focus-within:opacity-0", menuOpen && "opacity-0", "pointer-coarse:hidden")}
          >
            {shortAgo(live ? target.createdAt : target.updatedAt, now)}
          </time>
          <span className={cx("absolute inset-y-0 right-0 flex items-center transition-opacity pointer-coarse:static pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 pointer-fine:group-focus-within:opacity-100", menuOpen && "pointer-fine:opacity-100")}>
            <Menu
              label={`More for ${task.title}`}
              placement="down"
              onOpenChange={setMenuOpen}
              items={items}
              trigger={<Ellipsis className="size-4" strokeWidth={2} aria-hidden="true" />}
              triggerClassName="pressable inline-flex size-11 items-center justify-center rounded-md text-muted hover:bg-surface-3 hover:text-fg pointer-fine:size-8"
            />
          </span>
        </span>
      </span>
    </div>
  );
}
