import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { X } from "lucide-react";
import type { CreateTaskRequest, Task } from "@superskill/protocol";
import { Composer } from "../../composer/components/Composer";
import { openPalette } from "../../palette/paletteStore";
import { useCancelTask, useCreateTask } from "../hooks/useTasks";
import { isActive } from "../labels";
import { fillComposer } from "../../composer/fillStore";
import { toast } from "../../../shared/toast/toast";

/** Follow-ups continue the same session: same workspace, mode and agent. Docked at the bottom. */
export function FollowUpComposer({ task }: { task: Task }) {
  const create = useCreateTask();
  const [, navigate] = useLocation();
  const busy = isActive(task.status);
  const cancel = useCancelTask(task.id);
  // Typed while Jarvis works: held here and sent as the follow-up the moment the task ends.
  const [queued, setQueued] = useState<{ req: CreateTaskRequest; key: string } | null>(null);
  const sending = useRef(false);
  const send = async (req: CreateTaskRequest, idempotencyKey: string) => {
    const next = await create.mutateAsync({ req, idempotencyKey });
    navigate(`/t/${next.id}`);
  };
  useEffect(() => {
    if (busy || !queued || sending.current) return;
    sending.current = true;
    const held = queued;
    void send(held.req, held.key).then(
      () => setQueued(null),
      (e: unknown) => {
        // Not lost: the text goes back into the field to send again.
        setQueued(null);
        fillComposer(`jarvis.draft.${task.id}`, held.req.prompt);
        toast("Couldn't send your queued message", "danger", { description: e instanceof Error ? e.message : undefined });
      },
    ).finally(() => {
      sending.current = false;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busy, queued]);
  return (
    <div className="shrink-0 px-3 pt-2 pb-[calc(0.75rem+env(safe-area-inset-bottom))] wide:px-8 wide:pb-[max(1.75rem,4vh)]">
      <div className="mx-auto w-full max-w-3xl">
        {queued ? (
          <div className="mb-2 flex items-center gap-2 rounded-xl bg-surface-2 px-3 py-2 text-sm">
            <span className="shrink-0 text-xs text-muted">Queued</span>
            <span className="min-w-0 flex-1 truncate">{queued.req.prompt}</span>
            <button type="button" aria-label="Remove queued message" onClick={() => setQueued(null)} className="pressable -my-2 inline-flex size-11 shrink-0 items-center justify-center rounded-md text-muted hover:bg-surface-3 hover:text-fg pointer-fine:my-0 pointer-fine:size-8">
              <X className="size-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        ) : null}
        <Composer
          label="Follow-up message"
          placeholder={busy ? "Type to queue a reply" : "Reply to Jarvis"}
          disabled={!!queued}
          disabledReason="Queued: sends when this finishes"
          draftKey={`jarvis.draft.${task.id}`}
          withAttachments
          stop={busy ? { onStop: () => cancel.mutate(), pending: cancel.isPending } : undefined}
          onCommand={openPalette}
          slash={{ agent: task.agent, workspaceId: task.workspaceId }}
          onSubmit={async ({ prompt, source, attachments, libraryFileIds }, idempotencyKey) => {
            const req: CreateTaskRequest = { workspaceId: task.workspaceId, prompt, mode: task.mode, source, attachments, libraryFileIds, agent: task.agent, continueTaskId: task.id };
            if (busy) setQueued({ req, key: idempotencyKey });
            else await send(req, idempotencyKey);
          }}
        />
      </div>
    </div>
  );
}
