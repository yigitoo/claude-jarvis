import { useMemo } from "react";
import { Button } from "../../../shared/ui/Button";
import { Skeleton } from "../../../shared/ui/Skeleton";
import { buildLog } from "../taskLog";
import { useTask } from "../hooks/useTasks";
import { PromptBubble } from "./PromptBubble";
import { TaskOutcome } from "./TaskOutcome";
import { Transcript } from "./Transcript";

/** Enough history to read back; older turns stay one tap away through the follow-up link. */
const MAX_TURNS = 20;

/**
 * The turns a follow-up continues, oldest first, above it in the same stream: each follow-up is
 * its own task on the computer (it resumes the agent's session), but on screen it is one
 * conversation, not a fresh page that forgot what was said.
 */
export function EarlierTurns({ id, depth = 1 }: { id: string; depth?: number }) {
  const turn = useTask(id);
  const detail = turn.data;
  const streamedText = useMemo(
    () => (detail ? (buildLog(detail.events).flatMap((i) => (i.kind === "text" ? [i.text] : [])).at(-1) ?? "") : ""),
    [detail],
  );
  // Not a silent gap: the chat says its earlier part is coming, or that it couldn't be loaded.
  if (!detail) {
    if (turn.isError) {
      return (
        <p className="flex items-center gap-3 text-sm text-muted" role="status">
          Couldn't load the earlier part of this chat.
          <Button size="sm" onClick={() => void turn.refetch()}>
            Try again
          </Button>
        </p>
      );
    }
    return (
      <div className="flex flex-col gap-3" aria-label="Loading earlier messages">
        <Skeleton className="ml-auto h-10 w-2/3 rounded-xl" />
        <Skeleton className="h-16 w-full" />
      </div>
    );
  }
  const { task, events } = detail;
  return (
    <>
      {task.continueTaskId && depth < MAX_TURNS ? <EarlierTurns id={task.continueTaskId} depth={depth + 1} /> : null}
      <section aria-label="Earlier in this chat" className="flex flex-col gap-6">
        <PromptBubble task={task} />
        <Transcript events={events} running={false} workspaceId={task.workspaceId} />
        <TaskOutcome task={task} streamedText={streamedText} />
      </section>
    </>
  );
}
