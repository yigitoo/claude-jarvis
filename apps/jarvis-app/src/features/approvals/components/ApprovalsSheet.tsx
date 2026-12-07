import { useQueryClient } from "@tanstack/react-query";
import type { TaskDetail } from "@superskill/protocol";
import { queryKeys } from "../../../shared/api/queryKeys";
import { Sheet } from "../../../shared/ui/Sheet";
import { usePendingApprovals } from "../cache";
import { useApprovalsSheet } from "../sheetStore";
import { ApprovalCard } from "./ApprovalCard";

export function ApprovalsSheet() {
  const { isOpen, close } = useApprovalsSheet();
  const pending = usePendingApprovals();
  const qc = useQueryClient();
  const titleOf = (taskId: string) => qc.getQueryData<TaskDetail>(queryKeys.task(taskId))?.task.title;

  return (
    <Sheet
      open={isOpen}
      onClose={close}
      title="Approvals"
      description={pending.length ? `${pending.length} waiting. Unanswered requests are denied when the timer runs out.` : undefined}
    >
      {pending.length === 0 ? (
        <div className="px-5 py-8">
          <p className="text-sm font-medium">Nothing waiting</p>
          <p className="mt-1 text-sm text-muted">When a task wants to run a command or edit files, it asks here first.</p>
          <p className="mt-2 text-sm text-muted">Risky steps wait for your answer, and a request nobody answers is denied when its timer runs out.</p>
        </div>
      ) : (
        <ul className="flex flex-col gap-3 p-4">
          {pending.map((a) => (
            <li key={a.id}>
              <ApprovalCard approval={a} taskTitle={titleOf(a.taskId)} onNavigate={close} />
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}
