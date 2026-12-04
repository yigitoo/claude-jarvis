import { useQueryClient } from "@tanstack/react-query";
import type { Task, TaskDetail } from "@superskill/protocol";
import { queryKeys } from "../../../shared/api/queryKeys";
import { usePendingApprovals } from "../../approvals/cache";
import { ApprovalCard } from "../../approvals/components/ApprovalCard";
import { useApprovalsSheet } from "../../approvals/sheetStore";
import { TaskGroup } from "./TaskGroup";

/**
 * "Needs you": the most urgent request as a full card (high risk first), the rest one tap
 * away, then tasks that wait on you but whose request has not reached this device yet.
 */
export function HomeApprovals({ tasks, count, now }: { tasks: Task[]; count: number; now: number }) {
  const pending = usePendingApprovals();
  const { open } = useApprovalsSheet();
  const qc = useQueryClient();
  const first = [...pending].sort((a, b) => Number(b.risk === "high") - Number(a.risk === "high"))[0];
  const title = first ? qc.getQueryData<TaskDetail>(queryKeys.task(first.taskId))?.task.title : undefined;
  const more = pending.length - 1;
  if (!first && tasks.length === 0) return null;
  return (
    <TaskGroup id="needs-you" title="Needs you" count={count} tasks={tasks} now={now}>
      {first ? (
        <div className="flex flex-col gap-1">
          <ApprovalCard approval={first} taskTitle={title} />
          {more > 0 ? (
            <button type="button" onClick={open} className="pressable inline-flex h-11 items-center self-end rounded-md px-3 text-sm text-muted hover:bg-surface-2 hover:text-fg pointer-fine:h-8">
              {more} more waiting
            </button>
          ) : null}
        </div>
      ) : null}
    </TaskGroup>
  );
}
