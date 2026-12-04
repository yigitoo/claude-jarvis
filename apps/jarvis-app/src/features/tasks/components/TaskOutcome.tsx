import { Volume2 } from "lucide-react";
import type { Task } from "@superskill/protocol";
import { Markdown } from "../../../shared/ui/Markdown";
import { Notice } from "../../../shared/ui/Notice";
import { Button } from "../../../shared/ui/Button";
import { markdownToSpeech } from "../../../shared/lib/markdown";
import { speechLang, useSettings } from "../../settings/store";
import { speak } from "../../voice/speech";
import { UsageFooter } from "./UsageFooter";

/** End of a task: failure reason, or the final summary when it adds to the stream, then usage. */
export function TaskOutcome({ task, streamedText }: { task: Task; streamedText: string }) {
  const settings = useSettings();
  const showResult = task.result && task.result.trim() !== streamedText.trim();
  return (
    <div className="flex flex-col gap-4">
      {task.status === "failed" ? <Notice tone="danger" title="This task failed">{task.error ?? "No details were reported."}</Notice> : null}
      {task.status === "cancelled" ? <p className="text-sm text-muted">Stopped. Anything already done on disk stays done.</p> : null}
      {showResult && task.result ? (
        <section aria-label="Result" className="rounded-lg border border-line bg-surface p-4">
          <Markdown source={task.result} />
        </section>
      ) : null}
      {task.usage ? <UsageFooter usage={task.usage} /> : null}
      {task.result && "speechSynthesis" in window ? (
        <div>
          <Button size="sm" variant="ghost" className="-ml-2 text-muted" onClick={() => speak(markdownToSpeech(task.result ?? ""), speechLang(settings))}>
            <Volume2 className="size-4" strokeWidth={1.75} aria-hidden="true" />
            Read aloud
          </Button>
        </div>
      ) : null}
    </div>
  );
}
