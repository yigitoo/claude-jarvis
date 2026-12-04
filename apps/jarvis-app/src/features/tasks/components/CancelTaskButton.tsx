import { Square } from "lucide-react";
import { Button } from "../../../shared/ui/Button";
import { useCancelTask } from "../hooks/useTasks";

export function CancelTaskButton({ taskId }: { taskId: string }) {
  const cancel = useCancelTask(taskId);
  return (
    <Button size="sm" onClick={() => cancel.mutate()} loading={cancel.isPending} title="Stop this task">
      {cancel.isPending ? null : <Square className="size-3 fill-current" aria-hidden="true" />}
      Stop
    </Button>
  );
}
