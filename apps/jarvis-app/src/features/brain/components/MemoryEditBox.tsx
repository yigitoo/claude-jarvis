import { useEffect, useState, type FormEvent } from "react";
import { ArrowUp } from "lucide-react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { isTerminalTaskStatus } from "@superskill/protocol";
import { newIdempotencyKey } from "../../../shared/api";
import { cx } from "../../../shared/lib/cx";
import { toast, toastError } from "../../../shared/toast/toast";
import { useSettings } from "../../settings/store";
import { useCreateTask, useTask } from "../../tasks/hooks/useTasks";
import { memoryEditPrompt } from "../memoryGroups";

/** Watches the memory update until it ends, then refreshes Memory and says how it went. */
function useWhenDone(taskId: string | null, onDone: (ok: boolean, reply: string | null) => void) {
  const detail = useTask(taskId ?? "");
  const task = taskId ? detail.data?.task : undefined;
  const done = task ? isTerminalTaskStatus(task.status) : false;
  useEffect(() => {
    if (!task || !done) return;
    onDone(task.status === "succeeded", task.result ?? task.error ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done, task?.id]);
  useEffect(() => {
    if (!taskId || done) return;
    const t = setInterval(() => void detail.refetch(), 2000);
    return () => clearInterval(t);
  }, [taskId, done, detail]);
  return task;
}

/**
 * "Tell Jarvis what to remember, change or forget": an Ask-mode chat that may only edit memory
 * pages. Memory refreshes when it's done; the chat stays in the list like any other.
 */
export function MemoryEditBox({ inline = false }: { inline?: boolean }) {
  const [text, setText] = useState("");
  const [taskId, setTaskId] = useState<string | null>(null);
  const { workspaceId } = useSettings();
  const create = useCreateTask();
  const qc = useQueryClient();
  const task = useWhenDone(taskId, (ok, reply) => {
    setTaskId(null);
    void qc.invalidateQueries({ queryKey: ["brain"] });
    const first = reply?.split("\n").find((l) => l.trim() && !l.startsWith("#"))?.trim();
    toast(ok ? "Memory updated" : "Memory wasn't changed", ok ? "success" : "danger", first ? { description: first.slice(0, 200) } : {});
  });
  const busy = create.isPending || taskId !== null;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const said = text.trim();
    if (!said || busy) return;
    if (!workspaceId) return void toast("Pick a project first", "danger", { description: "Memory changes run as a short chat in a project." });
    create.mutate(
      { req: { workspaceId, prompt: memoryEditPrompt(said), mode: "ask", source: "text" }, idempotencyKey: newIdempotencyKey() },
      {
        onSuccess: (t) => {
          setText("");
          setTaskId(t.id);
        },
        onError: (err) => toastError("Couldn't ask Jarvis", err),
      },
    );
  };

  return (
    <div className={inline ? "sticky bottom-0 -mx-1 bg-surface/95 px-1 pt-3 pb-1 backdrop-blur max-sm:bg-bg/95" : "border-t border-line bg-bg/95 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur"}>
      <form onSubmit={submit} className={cx("flex w-full items-center gap-2", !inline && "page-x")}>
        <label className="flex min-h-12 flex-1 items-center gap-2 rounded-full bg-surface px-4 ring-1 ring-line focus-within:ring-2 focus-within:ring-signal/60">
          <span className="sr-only">Tell Jarvis what to remember, change or forget</span>
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={1000}
            disabled={busy}
            placeholder={busy ? "Updating memory…" : "Tell Jarvis what to remember, change or forget"}
            className="min-w-0 flex-1 bg-transparent text-[15px] text-fg placeholder:text-subtle focus:outline-none disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={!text.trim() || busy}
            aria-label="Send"
            className={cx("pressable inline-flex size-8 shrink-0 items-center justify-center rounded-full transition-colors", text.trim() && !busy ? "bg-signal text-signal-fg" : "bg-surface-2 text-subtle")}
          >
            <ArrowUp className="size-4" strokeWidth={2.25} aria-hidden="true" />
          </button>
        </label>
      </form>
      {task ? (
        <p className={cx("pt-1.5 text-xs text-muted", !inline && "page-x")} aria-live="polite">
          Updating memory… <Link href={`/t/${task.id}`} className="underline underline-offset-2 hover:text-fg">See the chat</Link>
        </p>
      ) : null}
    </div>
  );
}
