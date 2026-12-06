import type { Task } from "@superskill/protocol";
import { openFileDialog } from "../../code/fileDialog";
import { MentionText } from "../../composer/mention/MentionText";

/** What you asked, as your side of the conversation. */
export function PromptBubble({ task }: { task: Task }) {
  return (
    <div className="flex flex-col items-end gap-1.5 pl-10">
      <p className="rounded-lg rounded-br-sm bg-surface-2 chat-text px-4 py-2.5 whitespace-pre-wrap">
        <MentionText text={task.prompt} onOpen={(path) => openFileDialog(task.workspaceId, path)} />
      </p>
    </div>
  );
}
