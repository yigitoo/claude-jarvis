import { useLocation } from "wouter";
import type { Task } from "@superskill/protocol";
import { Composer } from "../../composer/components/Composer";
import { useCreateTask } from "../hooks/useTasks";
import { isActive } from "../labels";

/** Follow-ups continue the same session: same workspace, mode and agent. */
export function FollowUpComposer({ task }: { task: Task }) {
  const create = useCreateTask();
  const [, navigate] = useLocation();
  const busy = isActive(task.status);
  return (
    <div className="safe-bottom shrink-0 border-t border-line bg-bg px-3 pt-3 pb-3 wide:px-6">
      <div className="mx-auto w-full max-w-[72ch]">
        <Composer
          compact
          label="Follow-up message"
          placeholder="Follow up…"
          disabled={busy}
          disabledReason="You can follow up when this finishes"
          draftKey={`jarvis.draft.${task.id}`}
          withAttachments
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
