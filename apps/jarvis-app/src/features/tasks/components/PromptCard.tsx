import { Link } from "wouter";
import type { Task } from "@superskill/protocol";
import { relative } from "../../../shared/lib/format";
import { useAgents, useWorkspaces } from "../../computer/hooks/useComputer";
import { modeLabel } from "../labels";

/** What you asked, with its context in one muted line. */
export function PromptCard({ task }: { task: Task }) {
  const { nameOf } = useAgents();
  const { data: workspaces } = useWorkspaces();
  const ws = workspaces?.find((w) => w.id === task.workspaceId)?.name;
  const meta = [modeLabel[task.mode], nameOf(task.agent), ws].filter(Boolean).join(" · ");
  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-xs text-muted">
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
      <p className="rounded-lg bg-surface-2 px-3.5 py-2.5 text-base whitespace-pre-wrap">{task.prompt}</p>
    </div>
  );
}
