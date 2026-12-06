import type { Task } from "@superskill/protocol";

/** What you asked, as your side of the conversation. */
export function PromptBubble({ task }: { task: Task }) {
  return (
    <div className="flex flex-col items-end gap-1.5 pl-10">
      <p className="rounded-lg rounded-br-sm bg-surface-2 px-4 py-2.5 text-base whitespace-pre-wrap">{task.prompt}</p>
    </div>
  );
}
