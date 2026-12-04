import { useMemo } from "react";
import type { TaskDetail } from "@superskill/protocol";
import { ScreenHeader } from "../../../shared/ui/ScreenHeader";
import { usePendingApprovals } from "../../approvals/cache";
import { ApprovalCard } from "../../approvals/components/ApprovalCard";
import { useStickToBottom } from "../hooks/useStickToBottom";
import { buildLog } from "../taskLog";
import { isActive, statusLabel } from "../labels";
import { CancelTaskButton } from "./CancelTaskButton";
import { FollowUpComposer } from "./FollowUpComposer";
import { PromptCard } from "./PromptCard";
import { StatusPill } from "./StatusPill";
import { TaskOutcome } from "./TaskOutcome";
import { Transcript } from "./Transcript";

/** Header, live transcript, pending approvals for this task, outcome, follow-up. */
export function TaskStream({ detail }: { detail: TaskDetail }) {
  const { task, events } = detail;
  const running = isActive(task.status);
  const approvals = usePendingApprovals(task.id);
  const { ref, onScroll } = useStickToBottom<HTMLDivElement>(events.length + approvals.length);
  const streamedText = useMemo(
    () => buildLog(events).flatMap((i) => (i.kind === "text" ? [i.text] : [])).at(-1) ?? "",
    [events],
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      <ScreenHeader
        title={task.title}
        actions={
          <>
            <span className="hidden sm:inline-flex">
              <StatusPill status={task.status} />
            </span>
            {running ? <CancelTaskButton taskId={task.id} /> : null}
          </>
        }
      />
      <p className="sr-only" role="status">
        Status: {statusLabel[task.status]}
      </p>
      <div ref={ref} onScroll={onScroll} className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-[72ch] flex-col gap-6 px-4 py-5 wide:px-6">
          <PromptCard task={task} />
          <Transcript events={events} running={running} />
          {approvals.map((a) => (
            <ApprovalCard key={a.id} approval={a} />
          ))}
          {!running ? <TaskOutcome task={task} streamedText={streamedText} /> : null}
        </div>
      </div>
      <FollowUpComposer task={task} />
    </div>
  );
}
