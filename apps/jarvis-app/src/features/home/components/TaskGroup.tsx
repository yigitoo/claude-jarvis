import { useState, type ReactNode } from "react";
import type { Task } from "@superskill/protocol";
import { SectionHeader } from "../../../shared/ui/SectionHeader";
import { cx } from "../../../shared/lib/cx";
import { TaskRow } from "../../tasks/components/TaskRow";

/**
 * A home group ("Jarvis is working 2"): a counted header and two-line task rows. With `pageSize`
 * it shows that many and a "Load more" button for the next page, and the rows scroll inside
 * their own box so a long day never pushes the rest of Home away.
 */
export function TaskGroup({ id, title, tasks, now, count, children, pageSize }: { id: string; title: string; tasks: Task[]; now: number; count?: number; children?: ReactNode; pageSize?: number }) {
  const [shown, setShown] = useState(pageSize ?? Infinity);
  if (tasks.length === 0 && !children) return null;
  const visible = tasks.slice(0, shown);
  const rest = tasks.length - visible.length;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-1">
      <SectionHeader id={id} count={count ?? tasks.length} className="px-3">
        {title}
      </SectionHeader>
      {children}
      {tasks.length ? (
        <ul className={cx("flex flex-col", !!pageSize && "max-h-[min(34rem,55vh)] overflow-y-auto overscroll-contain rounded-xl")}>
          {visible.map((t) => (
            <li key={t.id}>
              <TaskRow task={t} now={now} variant="feed" />
            </li>
          ))}
          {!!pageSize && rest > 0 ? (
            <li className="px-3 pt-1 pb-2">
              <button
                type="button"
                onClick={() => setShown((n) => n + pageSize)}
                className="pressable inline-flex min-h-11 items-center rounded-md px-2 text-sm text-muted hover:bg-surface-2 hover:text-fg pointer-fine:min-h-8"
              >
                Load more <span className="ml-1.5 tabular-nums text-subtle">{rest}</span>
              </button>
            </li>
          ) : null}
        </ul>
      ) : null}
    </section>
  );
}
