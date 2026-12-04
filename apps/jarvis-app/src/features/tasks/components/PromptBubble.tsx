import { Link } from "wouter";
import type { Task } from "@superskill/protocol";
import { relative } from "../../../shared/lib/format";
import { useAgents, useWorkspaces } from "../../computer/hooks/useComputer";
import { modeLabel } from "../labels";

/** What you asked, as your side of the conversation, with its context as a fine label above. */
export function PromptBubble({ task }: { task: Task }) {
  const { nameOf } = useAgents();
  const { data: workspaces } = useWorkspaces();
  const ws = workspaces?.find((w) => w.id === task.workspaceId)?.name;
  const meta = [modeLabel[task.mode], nameOf(task.agent), ws].filter(Boolean).join(" · ");
  return (
    <div className="flex flex-col items-end gap-1.5 pl-10">
      <p className="micro-label">
        {meta} · <time dateTime={task.createdAt}>{relative(task.createdAt)}</time>
        {task.continueTaskId ? (
          <>
            {" · "}
            <Link href={`/t/${task.continueTaskId}`} className="underline underline-offset-2 hover:text-fg">
              follow-up
            </Link>
          </>
        ) : null}
      </p>
      <p className="rounded-[22px] rounded-br-md bg-surface-2 px-4 py-2.5 text-base whitespace-pre-wrap">{task.prompt}</p>
    </div>
  );
}
