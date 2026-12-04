import { Link, useRoute } from "wouter";
import type { Task } from "@superskill/protocol";
import { cx } from "../../../shared/lib/cx";
import { shortAgo } from "../../../shared/lib/format";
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
  return (
    <Link
      href={`/t/${task.id}`}
      onClick={onNavigate}
      aria-current={selected ? "page" : undefined}
      className={cx(
        "pressable flex items-center gap-3 rounded-md px-3 py-2 hover:bg-surface-2",
        feed ? "min-h-15 gap-3.5" : "min-h-13 pointer-fine:min-h-11 pointer-fine:py-1.5",
        selected && "bg-surface-2",
      )}
    >
      {feed ? <StatusGlyph status={task.status} /> : null}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className={cx("truncate", feed ? "text-base" : "text-sm")}>{task.title}</span>
        <span className="truncate text-xs text-muted">
          {meta}
          {meta && state ? " · " : null}
          {state ? <span className={cx(task.status === "waiting_approval" && "text-signal-text", task.status === "failed" && "text-danger-text")}>{state}</span> : null}
        </span>
      </span>
      <time
        dateTime={live ? task.createdAt : task.updatedAt}
        title={live ? "Running for" : "Finished"}
        className="shrink-0 self-start pt-0.5 text-right font-mono text-xs text-subtle tabular-nums"
      >
        {shortAgo(live ? task.createdAt : task.updatedAt, now)}
      </time>
    </Link>
  );
}
