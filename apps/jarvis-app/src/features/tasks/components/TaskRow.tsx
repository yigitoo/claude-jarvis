import { useState, type MouseEvent } from "react";
import { Archive, Ellipsis, Pencil, Pin, PinOff, Trash2 } from "lucide-react";
import { InlineRename } from "../../../shared/ui/InlineRename";
import { Menu, type MenuItem } from "../../../shared/ui/Menu";
import { askDeleteTask } from "../deleteStore";
import { useManageTask } from "../hooks/useManageTask";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useLocation, useRoute } from "wouter";
import type { Task } from "@superskill/protocol";
import { cx } from "../../../shared/lib/cx";
import { shortAgo } from "../../../shared/lib/format";
import { canMorph, openTask } from "../../../shared/lib/viewTransition";
import { api } from "../../../shared/api";
import { queryKeys } from "../../../shared/api/queryKeys";
import { useTaskMeta } from "../hooks/useTaskMeta";
import { isActive, statusLabel } from "../labels";
import { StatusGlyph } from "./StatusGlyph";

/**
 * One task on two lines: the title never gives up width to the status. Line two says who and
 * where (agent · workspace) and, when it is not plainly done, the state in words. The time is
 * tabular mono at the trailing edge: how long it has been going, or how long ago it ended.
 * "list" is the dense history in the sidebar; "feed" is the home screen, with a status glyph.
 */
export function TaskRow({ task, now, onNavigate, variant = "list" }: { task: Task; now: number; onNavigate?: () => void; variant?: "list" | "feed" }) {
  const [, params] = useRoute("/t/:id");
  const meta = useTaskMeta()(task);
  const selected = params?.id === task.id;
  const live = isActive(task.status);
  const state = task.status === "succeeded" ? null : statusLabel[task.status];
  const feed = variant === "feed";
  const [, navigate] = useLocation();
  const qc = useQueryClient();
  const href = `/t/${task.id}`;
  const manage = useManageTask();
  const [menuOpen, setMenuOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const items: MenuItem[] = [
    { label: task.pinned ? "Unpin" : "Pin", icon: task.pinned ? PinOff : Pin, onSelect: () => manage.togglePin(task) },
    { label: "Rename", icon: Pencil, onSelect: () => setRenaming(true) },
    { label: "Archive", icon: Archive, onSelect: () => manage.archive(task) },
    { label: "Delete", icon: Trash2, tone: "danger", disabled: live, onSelect: () => askDeleteTask(task) },
  ];
  // Start loading the task as the finger goes down, so its screen is ready when the title lands.
  const prefetch = () =>
    void qc.prefetchQuery({
      queryKey: queryKeys.task(task.id),
      queryFn: () => api.getTask(task.id),
      staleTime: 10_000,
    });
  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    onNavigate?.();
    if (selected || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0 || !canMorph()) return;
    e.preventDefault();
    openTask(() => navigate(href), task.id);
  };
  if (feed && renaming)
    return (
      <div className="flex min-h-15 items-center gap-3.5 rounded-md bg-surface-2 px-3 py-2">
        <StatusGlyph status={task.status} />
        <InlineRename value={task.title} label="Chat name" className="w-full text-base" onSave={(t) => manage.rename(task, t)} onDone={() => setRenaming(false)} />
      </div>
    );
  const link = (
    <Link
      href={href}
      onClick={onClick}
      onPointerDown={prefetch}
      onPointerEnter={prefetch}
      aria-current={selected ? "page" : undefined}
      className={cx(
        "pressable flex items-center gap-3 rounded-md px-3 py-2 hover:bg-surface-2",
        feed ? "min-h-15 gap-3.5" : "min-h-13 pointer-fine:min-h-11 pointer-fine:py-1.5",
        selected && "bg-surface-2",
      )}
    >
      {feed ? <StatusGlyph status={task.status} /> : null}
      <span className="flex min-w-0 flex-1 flex-col">
        <span data-vt-row-title={task.id} className={cx("truncate", feed ? "text-base" : "text-sm")}>
          {task.title}
        </span>
        <span className="truncate text-xs text-muted">
          {meta}
          {meta && state ? " · " : null}
          {state ? <span className={cx(task.status === "waiting_approval" && "text-signal-text", task.status === "failed" && "text-danger-text")}>{state}</span> : null}
        </span>
      </span>
      <time dateTime={live ? task.createdAt : task.updatedAt} title={live ? "Running for" : "Finished"} className={cx("shrink-0 self-start pt-0.5 text-right font-mono text-xs text-subtle tabular-nums", feed && "invisible pointer-fine:visible pointer-fine:group-hover:invisible pointer-fine:group-focus-within:invisible")}>
        {shortAgo(live ? task.createdAt : task.updatedAt, now)}
      </time>
    </Link>
  );
  if (!feed) return link;
  // Home rows: the time gives way to a "..." menu on hover (always there on touch screens).
  return (
    <div className="group relative">
      {link}
      <span className={cx("absolute top-1.5 right-1.5 transition-opacity duration-100", menuOpen ? "opacity-100" : "opacity-100 pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 pointer-fine:group-focus-within:opacity-100")}>
        <Menu
          label={`More for ${task.title}`}
          placement="down"
          onOpenChange={setMenuOpen}
          items={items}
          trigger={<Ellipsis className="size-4" strokeWidth={2} aria-hidden="true" />}
          triggerClassName="pressable inline-flex size-11 items-center justify-center rounded-md bg-surface-2 text-muted hover:bg-surface-3 hover:text-fg pointer-fine:size-8"
        />
      </span>
    </div>
  );
}
