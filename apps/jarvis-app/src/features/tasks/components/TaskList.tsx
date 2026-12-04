import { useNow } from "../../../shared/hooks/useNow";
import { SectionHeader } from "../../../shared/ui/SectionHeader";
import { Skeleton } from "../../../shared/ui/Skeleton";
import { useTaskList } from "../hooks/useTasks";
import { TaskRow } from "./TaskRow";

const RELATIVE_TIME_TICK_MS = 30_000;
const SKELETON_ROWS = 4;

/** Conversation history for the current workspace (drawer and desktop sidebar). */
export function TaskList({ workspaceId, onNavigate }: { workspaceId: string | null; onNavigate?: () => void }) {
  const tasks = useTaskList(workspaceId);
  const now = useNow(RELATIVE_TIME_TICK_MS);
  const items = tasks.data?.items ?? [];

  return (
    <section aria-labelledby="recent-heading" className="flex flex-col">
      <SectionHeader id="recent-heading" className="px-3" count={tasks.isSuccess ? items.length : undefined}>
        Recents
      </SectionHeader>
      {tasks.isError ? (
        <p className="px-3 py-2 text-xs text-danger-text">
          Couldn't load conversations.{" "}
          <button type="button" className="underline" onClick={() => void tasks.refetch()}>
            Retry
          </button>
        </p>
      ) : null}
      {tasks.isPending && workspaceId ? (
        <ul aria-hidden="true" className="flex flex-col gap-3 px-3 py-2">
          {Array.from({ length: SKELETON_ROWS }, (_, i) => (
            <li key={i}>
              <Skeleton className="h-3.5 w-3/4" />
            </li>
          ))}
        </ul>
      ) : null}
      {tasks.isSuccess && items.length === 0 ? <p className="px-3 py-2 text-xs text-muted">No conversations in this workspace yet.</p> : null}
      <ul className="flex flex-col">
        {items.map((t) => (
          <li key={t.id}>
            <TaskRow task={t} now={now} onNavigate={onNavigate} />
          </li>
        ))}
      </ul>
    </section>
  );
}
