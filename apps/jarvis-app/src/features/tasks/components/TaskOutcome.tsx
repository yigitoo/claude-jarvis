import { useState } from "react";
import { Check, Copy, RotateCcw, Volume2 } from "lucide-react";
import { useLocation } from "wouter";
import { newIdempotencyKey } from "../../../shared/api";
import { useCreateTask } from "../hooks/useTasks";
import { toast, toastError } from "../../../shared/toast/toast";
import type { Task } from "@superskill/protocol";
import { Markdown } from "../../../shared/ui/Markdown";
import { Notice } from "../../../shared/ui/Notice";
import { Button } from "../../../shared/ui/Button";
import { markdownToSpeech, stripDigest } from "../../../shared/lib/markdown";
import { speechLang, useSettings } from "../../settings/store";
import { speak } from "../../voice/speech";
import { UsageFooter } from "./UsageFooter";

/** End of a task: failure reason, or the final summary when it adds to the stream, then usage. */
export function TaskOutcome({ task, streamedText }: { task: Task; streamedText: string }) {
  const settings = useSettings();
  const visible = (md: string) => (settings.showDigest ? md : stripDigest(md)).trim();
  const result = visible(task.result ?? "");
  const streamed = visible(streamedText);
  const showResult = result !== "" && result !== streamed;
  // What the reply said: the final summary, else what streamed (a chat turn often has only that).
  const reply = result || streamed;
  const [copied, setCopied] = useState(false);
  const create = useCreateTask();
  const [, navigate] = useLocation();
  // The same request again, in the same thread (attachments aren't kept, so only the words).
  const retry = () =>
    void create
      .mutateAsync({
        req: { workspaceId: task.workspaceId, prompt: task.prompt, mode: task.mode, source: "text", agent: task.agent, continueTaskId: task.continueTaskId ?? undefined },
        idempotencyKey: newIdempotencyKey(),
      })
      .then(
        (next) => navigate(`/t/${next.id}`),
        (e: unknown) => toastError("Couldn't start it again", e),
      );
  const copyReply = () => {
    if (!navigator.clipboard) return toast("Couldn't copy", "danger");
    void navigator.clipboard.writeText(reply).then(
      () => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1600);
      },
      () => toast("Couldn't copy", "danger"),
    );
  };
  return (
    <div className="flex flex-col gap-4">
      {task.status === "failed" ? <Notice tone="danger" title="This didn't finish">{task.error ?? "No details were reported."}</Notice> : null}
      {task.status === "cancelled" ? <p className="text-sm text-muted">Stopped. Anything already done on disk stays done.</p> : null}
      {task.status === "failed" || task.status === "cancelled" ? (
        <div>
          <Button size="sm" variant="secondary" loading={create.isPending} onClick={retry}>
            <RotateCcw className="size-4" strokeWidth={1.75} aria-hidden="true" />
            Try again
          </Button>
        </div>
      ) : null}
      {showResult ? (
        <section aria-label="Result">
          <Markdown source={result} />
        </section>
      ) : null}
      {task.usage ? <UsageFooter usage={task.usage} /> : null}
      {reply ? (
        <div className="-ml-3 flex items-center gap-1">
          <Button size="sm" variant="ghost" className="text-muted" onClick={copyReply} aria-label="Copy reply">
            {copied ? <Check className="size-4" strokeWidth={1.75} aria-hidden="true" /> : <Copy className="size-4" strokeWidth={1.75} aria-hidden="true" />}
            {copied ? "Copied" : "Copy"}
          </Button>
          {"speechSynthesis" in window ? (
            <Button size="sm" variant="ghost" className="text-muted" onClick={() => speak(markdownToSpeech(reply), speechLang(settings))}>
              <Volume2 className="size-4" strokeWidth={1.75} aria-hidden="true" />
              Read aloud
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
