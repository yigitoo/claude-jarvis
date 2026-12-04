import { useQueryClient } from "@tanstack/react-query";
import type { TaskDetail } from "@superskill/protocol";
import { queryKeys } from "../../../shared/api/queryKeys";
import { usePendingApprovals } from "../../approvals/cache";
import { ApprovalCard } from "../../approvals/components/ApprovalCard";
import { useApprovalsSheet } from "../../approvals/sheetStore";
import { SectionHeader } from "../../../shared/ui/SectionHeader";

/** What needs you, inline: the most urgent request as a full card, the rest one tap away. */
export function HomeApprovals() {
  const pending = usePendingApprovals();
  const { open } = useApprovalsSheet();
  const qc = useQueryClient();
  if (pending.length === 0) return null;
  const first = [...pending].sort((a, b) => Number(b.risk === "high") - Number(a.risk === "high"))[0];
  if (!first) return null;
  const title = qc.getQueryData<TaskDetail>(queryKeys.task(first.taskId))?.task.title;
  const more = pending.length - 1;
  return (
    <section aria-labelledby="needs-you" className="flex flex-col gap-2">
      <SectionHeader
        id="needs-you"
        action={
          more > 0 ? (
            <button type="button" onClick={open} className="inline-flex h-8 items-center rounded-full px-2 text-xs text-muted hover:text-fg">
              {more} more waiting
            </button>
          ) : null
        }
      >
        Needs you
      </SectionHeader>
      <ApprovalCard approval={first} taskTitle={title} />
    </section>
  );
}
