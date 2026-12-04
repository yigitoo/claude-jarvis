import { useLocation } from "wouter";
import type { Task } from "@superskill/protocol";
import { Composer } from "../../composer/components/Composer";
import { openPalette } from "../../palette/paletteStore";
import { useCreateTask } from "../hooks/useTasks";
import { isActive } from "../labels";

/** Follow-ups continue the same session: same workspace, mode and agent. Docked at the bottom. */
export function FollowUpComposer({ task }: { task: Task }) {
  const create = useCreateTask();
  const [, navigate] = useLocation();
  const busy = isActive(task.status);
  return (
    <div className="shrink-0 px-3 pt-2 pb-[calc(0.75rem+env(safe-area-inset-bottom))] wide:px-8 wide:pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
      <div className="mx-auto w-full max-w-[68ch]">
        <Composer
          label="Follow-up message"
          placeholder="Reply to Jarvis"
          disabled={busy}
          disabledReason="Reply when this finishes"
          draftKey={`jarvis.draft.${task.id}`}
          withAttachments
          onCommand={openPalette}
          onSubmit={async ({ prompt, source, attachments }, idempotencyKey) => {
            const req = { workspaceId: task.workspaceId, prompt, mode: task.mode, source, attachments, agent: task.agent, continueTaskId: task.id };
            const next = await create.mutateAsync({ req, idempotencyKey });
            navigate(`/t/${next.id}`);
          }}
        />
      </div>
    </div>
  );
}
