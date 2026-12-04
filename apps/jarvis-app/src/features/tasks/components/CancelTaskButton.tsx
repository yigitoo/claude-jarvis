import { Square } from "lucide-react";
import { IconButton } from "../../../shared/ui/IconButton";
import { Loader } from "../../../shared/ui/Loader";
import { useCancelTask } from "../hooks/useTasks";

/** Stop: a round button with the stop square in signal red. */
export function CancelTaskButton({ taskId }: { taskId: string }) {
  const cancel = useCancelTask(taskId);
  return (
    <IconButton label="Stop this task" onClick={() => cancel.mutate()} disabled={cancel.isPending} className="bg-surface-2 text-fg hover:bg-surface-3">
      {cancel.isPending ? <Loader className="size-4" /> : <Square className="size-3.5 fill-danger text-danger" aria-hidden="true" />}
    </IconButton>
  );
}
