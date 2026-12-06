import { useState } from "react";
import { ArrowLeft, Check, ChevronRight, Copy, FilePen, FileSearch, Globe, Search, SquareTerminal, Wrench, X } from "lucide-react";
import type { LogItem } from "../taskLog";
import { cx } from "../../../shared/lib/cx";
import { toast } from "../../../shared/toast/toast";
import { IconButton } from "../../../shared/ui/IconButton";
import { Loader } from "../../../shared/ui/Loader";
import { Sheet } from "../../../shared/ui/Sheet";

type ToolItem = Extract<LogItem, { kind: "tool" }>;

const iconFor = (tool: string) => {
  if (tool === "Bash") return SquareTerminal;
  if (/^(Edit|MultiEdit|Write|NotebookEdit)$/.test(tool)) return FilePen;
  if (tool === "Read") return FileSearch;
  if (/^(Grep|Glob)$/.test(tool)) return Search;
  if (/^Web/.test(tool)) return Globe;
  return Wrench;
};

/** What a step is for: its own description, else the one-line summary. */
const titleOf = (t: ToolItem) => t.title ?? t.summary;
/** The full command or input; older events only have the summary ("Run: npm test"). */
const detailOf = (t: ToolItem) => t.detail ?? t.summary.replace(/^Run: /, "");

/** "Ran 3 commands" when all are shell commands, else "3 steps"; the latest while one runs. */
export function groupLabel(items: readonly ToolItem[]): string {
  const n = items.length;
  if (items.every((t) => t.tool === "Bash")) return n === 1 ? "Ran 1 command" : `Ran ${n} commands`;
  return n === 1 ? "1 step" : `${n} steps`;
}

function copy(text: string, what: string) {
  void navigator.clipboard?.writeText(text).then(
    () => toast(`${what} copied`, "info"),
    () => toast("Couldn't copy", "danger"),
  );
}

function StatusIcon({ item, className }: { item: ToolItem; className?: string }) {
  const r = item.result;
  if (r === null) return <Loader className={cx("size-3.5 text-signal", className)} />;
  return r.ok ? null : <X className={cx("size-3.5 text-danger", className)} strokeWidth={2} aria-label="failed" />;
}

/** One labelled block of the step view: a heading, then mono text you can copy. */
function Block({ label, text, copyLabel }: { label: string; text: string; copyLabel?: string }) {
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-muted">{label}</h3>
        {copyLabel ? (
          <IconButton label={`Copy ${copyLabel.toLowerCase()}`} onClick={() => copy(text, copyLabel)}>
            <Copy className="size-4" strokeWidth={1.75} aria-hidden="true" />
          </IconButton>
        ) : null}
      </div>
      <pre className="max-h-[40dvh] overflow-auto rounded-lg bg-surface-2 p-3.5 font-mono text-[13px] leading-relaxed break-words whitespace-pre-wrap text-fg/90">{text}</pre>
    </section>
  );
}

/** One step opened: what it was for, what it ran, what came back. */
function StepView({ item }: { item: ToolItem }) {
  const r = item.result;
  const output = r?.output ?? r?.summary;
  return (
    <div className="flex flex-col gap-6 px-5 pt-2 pb-6">
      {item.title ? (
        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-medium text-muted">Description</h3>
          <p className="rounded-lg bg-surface-2 p-3.5 text-[15px]">{item.title}</p>
        </section>
      ) : null}
      <Block label={item.tool === "Bash" ? "Command" : item.tool} text={detailOf(item)} copyLabel={item.tool === "Bash" ? "Command" : "Input"} />
      {r === null ? (
        <p className="flex items-center gap-2 text-sm text-muted">
          <Loader className="size-3.5 text-signal" /> Running…
        </p>
      ) : output ? (
        <Block label={r.ok ? "Output" : "Error"} text={output} copyLabel="Output" />
      ) : (
        <p className="text-sm text-subtle">No output.</p>
      )}
    </div>
  );
}

/**
 * Consecutive tool calls folded into one quiet line, as in Claude: "Ran 3 commands ›" (the
 * running step's title while it works). It opens a sheet of the steps; a step opens to its
 * description, full command and output.
 */
export function ToolGroup({ items }: { items: ToolItem[] }) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<string | null>(null);
  const running = items.find((t) => t.result === null);
  const failed = items.filter((t) => t.result && !t.result.ok).length;
  const selected = items.find((t) => t.key === step) ?? null;
  const label = groupLabel(items);
  const close = () => {
    setOpen(false);
    setStep(null);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="group -mx-1 flex min-h-9 max-w-full items-center gap-2 rounded-md px-1 text-left text-sm text-subtle hover:text-fg focus-visible:outline-2 focus-visible:outline-signal"
      >
        {running ? <Loader className="size-3.5 shrink-0 text-signal" /> : null}
        <span className="min-w-0 truncate">{running ? titleOf(running) : label}</span>
        {failed > 0 && !running ? <span className="shrink-0 text-danger-text">· {failed} failed</span> : null}
        <ChevronRight className="size-4 shrink-0 transition-transform group-hover:translate-x-0.5" strokeWidth={1.75} aria-hidden="true" />
      </button>

      <Sheet open={open} onClose={close} title={selected ? titleOf(selected) : label} bare>
        <header className="grid min-h-14 shrink-0 grid-cols-[44px_1fr_44px] items-center px-2 pt-1">
          {selected ? (
            <IconButton label="Back to steps" onClick={() => setStep(null)}>
              <ArrowLeft className="size-5" strokeWidth={1.75} aria-hidden="true" />
            </IconButton>
          ) : (
            <IconButton label="Close" onClick={close}>
              <X className="size-5" strokeWidth={1.75} aria-hidden="true" />
            </IconButton>
          )}
          <div className="min-w-0 text-center">
            <h2 className="truncate text-base font-semibold">{selected ? selected.tool : label}</h2>
            {selected ? <p className="text-xs text-muted">{selected.result === null ? "Running" : selected.result.ok ? "Done" : "Failed"}</p> : null}
          </div>
          <span />
        </header>

        {selected ? (
          <StepView item={selected} />
        ) : (
          <ol aria-label="Steps" className="relative flex flex-col px-3 pt-1 pb-6">
            {items.map((t, i) => {
              const Icon = iconFor(t.tool);
              return (
                <li key={t.key} className="relative">
                  {/* The thread between steps, as a timeline. */}
                  {i < items.length - 1 ? <span aria-hidden="true" className="absolute top-9 bottom-[-6px] left-[25px] w-px bg-line" /> : null}
                  <button
                    type="button"
                    onClick={() => setStep(t.key)}
                    className="flex w-full items-start gap-3 rounded-lg px-2.5 py-2.5 text-left hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-signal"
                  >
                    <span className="relative mt-px flex size-6 shrink-0 items-center justify-center rounded-md bg-surface-2 text-muted">
                      <Icon className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 block text-[15px] leading-snug break-words text-fg">{titleOf(t)}</span>
                      {t.title && t.detail ? <span className="mt-0.5 block truncate font-mono text-xs text-subtle">{t.detail.split("\n")[0]}</span> : null}
                    </span>
                    <StatusIcon item={t} className="mt-1 shrink-0" />
                    {t.result?.ok ? <Check className="mt-1 size-3.5 shrink-0 text-subtle" strokeWidth={2} aria-label="done" /> : null}
                  </button>
                </li>
              );
            })}
          </ol>
        )}
      </Sheet>
    </>
  );
}
