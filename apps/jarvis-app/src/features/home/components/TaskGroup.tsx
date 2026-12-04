import type { ReactNode } from "react";
import type { Task } from "@superskill/protocol";
import { SectionHeader } from "../../../shared/ui/SectionHeader";
import { TaskRow } from "../../tasks/components/TaskRow";

/** A home group ("Jarvis is working 2"): a counted header and two-line task rows. */
export function TaskGroup({ id, title, tasks, now, count, children }: { id: string; title: string; tasks: Task[]; now: number; count?: number; children?: ReactNode }) {
  if (tasks.length === 0 && !children) return null;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-1">
      <SectionHeader id={id} count={count ?? tasks.length} className="px-3">
        {title}
      </SectionHeader>
      {children}
      {tasks.length ? (
        <ul className="flex flex-col">
          {tasks.map((t) => (
            <li key={t.id}>
              <TaskRow task={t} now={now} variant="feed" />
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
