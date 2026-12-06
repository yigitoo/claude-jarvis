import type { TaskDetail } from "@superskill/protocol";
import { buildLog } from "./taskLog";

/** What a turn answered: its result, else the last thing it wrote, else why it stopped. */
function answerOf({ task, events }: TaskDetail): string {
  if (task.result?.trim()) return task.result.trim();
  const streamed = buildLog(events).flatMap((i) => (i.kind === "text" ? [i.text] : [])).at(-1)?.trim();
  if (streamed) return streamed;
  if (task.error) return `_${task.status}: ${task.error}_`;
  return `_${task.status}_`;
}

/** A whole chat, oldest turn first, as Markdown you can paste anywhere. */
export function chatMarkdown(turns: readonly TaskDetail[]): string {
  if (turns.length === 0) return "";
  const title = turns[turns.length - 1]!.task.title;
  const body = turns.map((t) => `## You\n\n${t.task.prompt.trim()}\n\n## Jarvis\n\n${answerOf(t)}`).join("\n\n");
  return `# ${title}\n\n${body}\n`;
}
