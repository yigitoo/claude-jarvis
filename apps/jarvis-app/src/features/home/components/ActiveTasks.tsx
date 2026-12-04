import { Link } from "wouter";
import { ChevronRight } from "lucide-react";
import type { Task } from "@superskill/protocol";
import { usePendingApprovals } from "../../approvals/cache";
import { StatusGlyph } from "../../tasks/components/StatusGlyph";
import { isActive, statusLabel } from "../../tasks/labels";

/** Tasks still working (without a pending request, which the card above already shows). */
export function ActiveTasks({ tasks }: { tasks: Task[] }) {
  const waiting = new Set(usePendingApprovals().map((a) => a.taskId));
  const live = tasks.filter((t) => isActive(t.status) && !waiting.has(t.id));
  if (live.length === 0) return null;
  return (
    <ul aria-label="In progress" className="flex flex-col">
      {live.map((t) => (
        <li key={t.id}>
          <Link href={`/t/${t.id}`} className="pressable flex min-h-12 items-center gap-3.5 rounded-md px-3 hover:bg-surface-2 pointer-fine:min-h-11">
            <StatusGlyph status={t.status} />
            <span className="min-w-0 flex-1 truncate text-base">{t.title}</span>
            <span className="shrink-0 text-xs text-signal-text">{statusLabel[t.status]}</span>
            <ChevronRight className="size-4 shrink-0 text-subtle" aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
