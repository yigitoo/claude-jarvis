import { Button } from "../../../shared/ui/Button";
import { Notice } from "../../../shared/ui/Notice";
import { Skeleton } from "../../../shared/ui/Skeleton";
import { ScreenHeader } from "../../../shared/ui/ScreenHeader";
import { useTask } from "../hooks/useTasks";
import { TaskStream } from "./TaskStream";

function TaskLoading() {
  return (
    <div className="flex flex-col">
      <ScreenHeader title={<Skeleton className="h-4 w-48" />} />
      <div className="mx-auto flex w-full max-w-[68ch] flex-col gap-3 px-5 py-5 wide:px-8">
        <Skeleton className="h-3 w-40" />
        <Skeleton className="h-16 rounded-lg" />
        <Skeleton className="h-3 w-4/5" />
        <Skeleton className="h-3 w-3/5" />
      </div>
    </div>
  );
}

/** Task stream; the open artifact shows over it in ArtifactSheet. */
export function TaskDetailScreen({ id }: { id: string }) {
  const task = useTask(id);

  if (task.isError) {
    return (
      <div className="flex flex-col">
        <ScreenHeader title="Chat" />
        <div className="p-4 wide:p-6">
          <Notice tone="danger" title="Couldn't open this chat" action={<Button size="sm" onClick={() => void task.refetch()}>Try again</Button>}>{task.error.message}</Notice>
        </div>
      </div>
    );
  }
  if (!task.data) return <TaskLoading />;
  return <TaskStream detail={task.data} />;
}
