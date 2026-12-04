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
import { PromptBubble } from "./PromptBubble";
import { StatusGlyph } from "./StatusGlyph";
import { TaskOutcome } from "./TaskOutcome";
import { Transcript } from "./Transcript";

/** The thread: your request, Jarvis's stream, what needs you, the outcome, then follow-up. */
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
        morphTaskId={task.id}
        subtitle={statusLabel[task.status]}
        icon={
          <span className="hidden size-8 shrink-0 items-center justify-center rounded-md bg-surface-2 sm:inline-flex">
            <StatusGlyph status={task.status} />
          </span>
        }
        actions={running ? <CancelTaskButton taskId={task.id} /> : null}
      />
      <p className="sr-only" role="status">
        Status: {statusLabel[task.status]}
      </p>
      <div ref={ref} onScroll={onScroll} className="fade-edges min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-[68ch] flex-col gap-6 px-5 pt-4 pb-8 wide:px-8">
          <PromptBubble task={task} />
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
