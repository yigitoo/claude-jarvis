import { DESKTOP_QUERY, useMediaQuery } from "../../../shared/hooks/useMediaQuery";
import { ResizableSplit } from "../../../shared/ui/ResizableSplit";
import { Notice } from "../../../shared/ui/Notice";
import { Skeleton } from "../../../shared/ui/Skeleton";
import { ScreenHeader } from "../../../shared/ui/ScreenHeader";
import { closeArtifact, openArtifactId } from "../../artifacts/uiStore";
import { OpenArtifact } from "../../artifacts/components/OpenArtifact";
import { useTask } from "../hooks/useTasks";
import { TaskStream } from "./TaskStream";

const SPLIT_KEY = "jarvis.split.task";

function TaskLoading() {
  return (
    <div className="flex flex-col">
      <ScreenHeader title={<Skeleton className="h-4 w-48" />} />
      <div className="mx-auto flex w-full max-w-[72ch] flex-col gap-3 px-4 py-5 lg:px-6">
        <Skeleton className="h-3 w-40" />
        <Skeleton className="h-16 rounded-lg" />
        <Skeleton className="h-3 w-4/5" />
        <Skeleton className="h-3 w-3/5" />
      </div>
    </div>
  );
}

/** Task stream; on desktop the open artifact sits beside it in a resizable split. */
export function TaskDetailScreen({ id }: { id: string }) {
  const task = useTask(id);
  const artifactId = openArtifactId.use();
  const desktop = useMediaQuery(DESKTOP_QUERY);

  if (task.isError) {
    return (
      <div className="flex flex-col">
        <ScreenHeader title="Task" />
        <div className="p-4 lg:p-6">
          <Notice tone="danger" title="Couldn't open this task">{task.error.message}</Notice>
        </div>
      </div>
    );
  }
  if (!task.data) return <TaskLoading />;
  const stream = <TaskStream detail={task.data} />;
  if (!desktop || !artifactId) return stream;
  return <ResizableSplit label="Resize task and artifact" storageKey={SPLIT_KEY} start={stream} end={<OpenArtifact id={artifactId} onClose={closeArtifact} />} />;
}
