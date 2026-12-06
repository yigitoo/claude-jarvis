import type { ReactNode } from "react";
import { ArrowLeft, Bot, BookmarkPlus, CircleAlert, Clock, Copy, Pencil, Send, Trash2, X } from "lucide-react";
import type { EmailTemplate, OutboxItem } from "@superskill/protocol";
import { templateFields } from "@superskill/protocol";
import { cx } from "../../../shared/lib/cx";
import { relative } from "../../../shared/lib/format";
import { Button } from "../../../shared/ui/Button";
import { IconButton } from "../../../shared/ui/IconButton";
import { deleteAfterConfirm } from "../../../shared/ui/confirmDelete";
import { sendTimeText, useCancelEmail, useRetryEmail, useTemplateMutations } from "../hooks";
import { initial, mailAt } from "../format";
import { TemplateForm } from "./TemplateSheet";

/** The bar over the reading pane: back (when the pane stands alone), then the item's actions. */
function ReaderBar({ onBack, label, children }: { onBack: () => void; label: string; children?: ReactNode }) {
  return (
    <div className="flex h-12 shrink-0 items-center gap-1 border-b border-line px-2 @4xl:px-4">
      <IconButton label={`Back to ${label}`} onClick={onBack} className="@4xl:hidden">
        <ArrowLeft className="size-5" strokeWidth={1.75} aria-hidden="true" />
      </IconButton>
      <div className="flex-1" />
      {children}
    </div>
  );
}

function Scroll({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 pt-5 pb-10 @4xl:px-8">{children}</div>
    </div>
  );
}

const statusText = (m: OutboxItem, now: number): { text: string; tone: "plain" | "signal" | "danger" } => {
  switch (m.status) {
    case "scheduled":
      return { text: `Goes out ${sendTimeText(m.sendAt)}`, tone: "signal" };
    case "sending":
      return { text: "Sending...", tone: "signal" };
    case "failed":
      return { text: `Not sent: ${m.error ?? "unknown error"}`, tone: "danger" };
    case "cancelled":
      return { text: "Cancelled before it went out", tone: "plain" };
    default:
      return { text: `Sent ${relative(m.sentAt ?? m.sendAt, now)}`, tone: "plain" };
  }
};

/** One sent or scheduled email, read in full. */
export function MessageView({
  m,
  now,
  onBack,
  backLabel,
  onSendAgain,
  onSaveTemplate,
}: {
  m: OutboxItem;
  now: number;
  onBack: () => void;
  backLabel: string;
  onSendAgain: () => void;
  onSaveTemplate: () => void;
}) {
  const cancel = useCancelEmail();
  const retry = useRetryEmail();
  const status = statusText(m, now);
  const full = new Date(mailAt(m)).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
  return (
    <>
      <ReaderBar onBack={onBack} label={backLabel}>
        <IconButton label="Send again" onClick={onSendAgain}>
          <Copy className="size-4.5" strokeWidth={1.75} aria-hidden="true" />
        </IconButton>
        <IconButton label="Save as template" onClick={onSaveTemplate}>
          <BookmarkPlus className="size-4.5" strokeWidth={1.75} aria-hidden="true" />
        </IconButton>
      </ReaderBar>
      <Scroll>
        <h2 className="text-xl font-semibold tracking-tight text-balance wide:font-display wide:text-2xl">{m.subject}</h2>
        {status.tone !== "plain" || m.status === "cancelled" ? (
          <div
            className={cx(
              "flex flex-wrap items-center gap-3 rounded-lg px-3 py-2.5 text-sm",
              status.tone === "danger" ? "bg-danger-soft text-danger-text" : status.tone === "signal" ? "bg-signal-soft text-fg" : "bg-surface-2 text-muted",
            )}
          >
            {status.tone === "danger" ? <CircleAlert className="size-4 shrink-0" strokeWidth={2} aria-hidden="true" /> : <Clock className="size-4 shrink-0" strokeWidth={2} aria-hidden="true" />}
            <span className="min-w-0 flex-1">{status.text}</span>
            {m.status === "scheduled" ? (
              <Button size="sm" onClick={() => cancel.mutate(m.id)} loading={cancel.isPending}>
                Cancel sending
              </Button>
            ) : m.status === "failed" ? (
              <Button size="sm" onClick={() => retry.mutate(m.id)} loading={retry.isPending}>
                Try again
              </Button>
            ) : null}
          </div>
        ) : null}
        <div className="flex items-start gap-3">
          <span aria-hidden="true" className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-3 text-sm font-semibold text-muted">
            {initial(m.from ?? "?")}
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span className="truncate font-semibold">{m.from ?? "Your account"}</span>
              <span className="text-xs text-subtle">{full}</span>
            </div>
            <span className="text-muted">
              to <span className="break-all">{m.to.join(", ")}</span>
            </span>
            {m.cc.length ? (
              <span className="text-muted">
                cc <span className="break-all">{m.cc.join(", ")}</span>
              </span>
            ) : null}
            {m.source === "agent" ? (
              <span className="inline-flex items-center gap-1 pt-0.5 text-xs text-subtle">
                <Bot className="size-3.5" strokeWidth={2} aria-hidden="true" />
                Written by a task, sent after you approved it
              </span>
            ) : null}
          </div>
        </div>
        <div className="text-[15px] leading-relaxed whitespace-pre-wrap break-words text-fg">{m.body}</div>
      </Scroll>
    </>
  );
}

/** Template text with each {{blank}} drawn as a chip, so you see what you will fill in. */
function WithBlanks({ text }: { text: string }) {
  const parts = text.split(/(\{\{\s*[\p{L}\p{N}_ .-]{1,40}?\s*\}\})/u);
  return (
    <>
      {parts.map((p, i) =>
        i % 2 ? (
          <span key={i} className="rounded-sm bg-signal-soft px-1 font-medium text-signal-text">
            {p.replace(/[{}]/g, "").trim()}
          </span>
        ) : (
          p
        ),
      )}
    </>
  );
}

/** A saved template: read it, write with it, edit it in place, or delete it. */
export function TemplateView({
  t,
  editing,
  onEdit,
  onDoneEditing,
  onBack,
  onUse,
  onDeleted,
}: {
  t: EmailTemplate;
  editing: boolean;
  onEdit: () => void;
  onDoneEditing: () => void;
  onBack: () => void;
  onUse: () => void;
  onDeleted: () => void;
}) {
  const { remove } = useTemplateMutations();
  const blanks = templateFields(`${t.subject}\n${t.body}`);
  const del = () => deleteAfterConfirm({ title: `Delete the "${t.name}" template?` }, () => remove.mutate(t, { onSuccess: onDeleted }));
  if (editing) {
    return (
      <>
        <ReaderBar onBack={onBack} label="Templates">
          <IconButton label="Stop editing" onClick={onDoneEditing}>
            <X className="size-4.5" strokeWidth={1.75} aria-hidden="true" />
          </IconButton>
        </ReaderBar>
        <Scroll>
          <h2 className="text-xl font-semibold tracking-tight wide:font-display wide:text-2xl">Edit template</h2>
          <TemplateForm key={t.id} editing={t} onSaved={onDoneEditing} onCancel={onDoneEditing} className="flex flex-col gap-4" />
        </Scroll>
      </>
    );
  }
  return (
    <>
      <ReaderBar onBack={onBack} label="Templates">
        <IconButton label="Edit" onClick={onEdit}>
          <Pencil className="size-4.5" strokeWidth={1.75} aria-hidden="true" />
        </IconButton>
        <IconButton label="Delete" onClick={del} className="hover:text-danger-text">
          <Trash2 className="size-4.5" strokeWidth={1.75} aria-hidden="true" />
        </IconButton>
      </ReaderBar>
      <Scroll>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            <p className="micro-label">Template</p>
            <h2 className="text-xl font-semibold tracking-tight text-balance wide:font-display wide:text-2xl">{t.name}</h2>
          </div>
          <Button variant="primary" size="sm" onClick={onUse}>
            <Send className="size-4" strokeWidth={2} aria-hidden="true" />
            Write with it
          </Button>
        </div>
        <div className="flex flex-col overflow-hidden rounded-lg ring-1 ring-line">
          <div className="flex gap-3 border-b border-line bg-surface-2/50 px-4 py-2.5 text-sm">
            <span className="shrink-0 text-subtle">Subject</span>
            <span className="min-w-0 break-words">{t.subject ? <WithBlanks text={t.subject} /> : <span className="text-subtle">(none)</span>}</span>
          </div>
          <div className="px-4 py-4 text-[15px] leading-relaxed whitespace-pre-wrap break-words">
            <WithBlanks text={t.body} />
          </div>
        </div>
        <p className="text-sm text-muted">
          {blanks.length
            ? `When you write with it you fill in ${blanks.length === 1 ? "one blank" : `${blanks.length} blanks`}: ${blanks.join(", ")}.`
            : "No blanks: it goes out as written. Write {{name}} where a word changes each time."}
        </p>
      </Scroll>
    </>
  );
}

/** A new template, written in the pane. */
export function NewTemplateView({ onBack, onSaved, initialDraft }: { onBack: () => void; onSaved: (t: EmailTemplate) => void; initialDraft?: { subject: string; body: string } }) {
  return (
    <>
      <ReaderBar onBack={onBack} label="Templates" />
      <Scroll>
        <div className="flex flex-col gap-1">
          <h2 className="text-xl font-semibold tracking-tight wide:font-display wide:text-2xl">New template</h2>
          <p className="text-sm text-muted">Write {"{{name}}"} where a word changes each time; you fill it in when you use the template.</p>
        </div>
        <TemplateForm initial={initialDraft} onSaved={onSaved} onCancel={onBack} className="flex flex-col gap-4" />
      </Scroll>
    </>
  );
}
