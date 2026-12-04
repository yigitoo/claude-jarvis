import { Link, useRoute } from "wouter";
import type { Task } from "@superskill/protocol";
import { cx } from "../../../shared/lib/cx";
import { shortAgo, usd } from "../../../shared/lib/format";
import { useAgents } from "../../computer/hooks/useComputer";
import { modeLabel, statusLabel } from "../labels";
import { StatusGlyph } from "./StatusGlyph";

/** Dense, calm row: glyph, title, one muted meta line, age. */
export function TaskRow({ task, now }: { task: Task; now: number }) {
  const [, params] = useRoute("/t/:id");
  const { nameOf, hasChoice } = useAgents();
  const selected = params?.id === task.id;
  const agent = hasChoice ? nameOf(task.agent) : null;
  const cost = task.usage?.costUsd;
  return (
    <Link
      href={`/t/${task.id}`}
      aria-current={selected ? "page" : undefined}
      className={cx(
        "pressable flex min-h-14 items-start gap-3 rounded-md px-2 py-2.5 hover:bg-surface-2",
        selected && "bg-surface-2",
      )}
    >
      <span className="mt-0.5">
        <StatusGlyph status={task.status} />
        <span className="sr-only">{statusLabel[task.status]}.</span>
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-sm font-medium">{task.title}</span>
        <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted">
          <span>{modeLabel[task.mode]}</span>
          {agent ? <span className="truncate">· {agent}</span> : null}
          {task.status === "waiting_approval" ? <span className="text-fg">· Needs approval</span> : null}
          {cost !== undefined ? <span className="tabular-nums">· {usd(cost)}</span> : null}
        </span>
      </span>
      <time dateTime={task.updatedAt} className="mt-0.5 shrink-0 text-xs text-muted tabular-nums">
        {shortAgo(task.updatedAt, now)}
      </time>
    </Link>
  );
}
