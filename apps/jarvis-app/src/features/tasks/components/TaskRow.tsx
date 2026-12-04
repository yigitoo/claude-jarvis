import { Link, useRoute } from "wouter";
import type { Task } from "@superskill/protocol";
import { cx } from "../../../shared/lib/cx";
import { shortAgo } from "../../../shared/lib/format";
import { isActive, statusLabel } from "../labels";
import { StatusGlyph } from "./StatusGlyph";

/** One conversation in the history: title, age; a glyph only when it is live or failed. */
export function TaskRow({ task, now, onNavigate }: { task: Task; now: number; onNavigate?: () => void }) {
  const [, params] = useRoute("/t/:id");
  const selected = params?.id === task.id;
  const notable = isActive(task.status) || task.status === "failed";
  return (
    <Link
      href={`/t/${task.id}`}
      onClick={onNavigate}
      aria-current={selected ? "page" : undefined}
      className={cx("pressable flex min-h-12 items-center gap-3 rounded-md px-3 hover:bg-surface-2 pointer-fine:min-h-9", selected && "bg-surface-2")}
    >
      <span className="min-w-0 flex-1 truncate text-sm">{task.title}</span>
      {notable ? <StatusGlyph status={task.status} className="size-3.5" /> : null}
      <span className="sr-only">{statusLabel[task.status]}.</span>
      <time dateTime={task.updatedAt} className="w-7 shrink-0 text-right font-mono text-xs text-subtle tabular-nums">
        {shortAgo(task.updatedAt, now)}
      </time>
    </Link>
  );
}
