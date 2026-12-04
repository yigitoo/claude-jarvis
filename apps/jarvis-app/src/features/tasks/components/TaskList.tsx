import { useNow } from "../../../shared/hooks/useNow";
import { EmptyState } from "../../../shared/ui/EmptyState";
import { Notice } from "../../../shared/ui/Notice";
import { SectionLabel } from "../../../shared/ui/SectionLabel";
import { Skeleton } from "../../../shared/ui/Skeleton";
import { Button } from "../../../shared/ui/Button";
import { useTaskList } from "../hooks/useTasks";
import { TaskRow } from "./TaskRow";

const RELATIVE_TIME_TICK_MS = 30_000;
const SKELETON_ROWS = 4;

export function TaskList({ workspaceId }: { workspaceId: string | null }) {
  const tasks = useTaskList(workspaceId);
  const now = useNow(RELATIVE_TIME_TICK_MS);
  const items = tasks.data?.items ?? [];

  return (
    <section aria-labelledby="recent-heading" className="flex flex-col">
      <SectionLabel id="recent-heading">Recent</SectionLabel>
      {tasks.isError ? (
        <Notice tone="danger" title="Couldn't load tasks" action={<Button size="sm" onClick={() => void tasks.refetch()}>Retry</Button>}>
          {tasks.error.message}
        </Notice>
      ) : null}
      {tasks.isPending && workspaceId ? (
        <ul aria-hidden="true" className="flex flex-col">
          {Array.from({ length: SKELETON_ROWS }, (_, i) => (
            <li key={i} className="flex h-14 items-start gap-3 px-2 py-2.5">
              <Skeleton className="size-4 rounded-full" />
              <span className="flex flex-1 flex-col gap-1.5">
                <Skeleton className="h-3.5 w-3/4" />
                <Skeleton className="h-3 w-1/3" />
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {tasks.isSuccess && items.length === 0 ? (
        <EmptyState title="No tasks in this workspace yet">Ask a question, plan a feature, or let it build. Tasks show up here with live status.</EmptyState>
      ) : null}
      <ul className="-mx-2 flex flex-col">
        {items.map((t) => (
          <li key={t.id}>
            <TaskRow task={t} now={now} />
          </li>
        ))}
      </ul>
    </section>
  );
}
