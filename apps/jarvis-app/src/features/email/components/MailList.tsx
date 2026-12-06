import { Bot, CircleAlert, Clock } from "lucide-react";
import type { EmailTemplate, OutboxItem } from "@superskill/protocol";
import { templateFields } from "@superskill/protocol";
import { cx } from "../../../shared/lib/cx";
import { initial, mailAt, mailTime, recipients, snippet } from "../format";

const row = "group flex w-full items-start gap-3 border-b border-line/70 px-4 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-signal";
const rowState = (on: boolean) => (on ? "bg-signal-soft" : "hover:bg-surface-2/70");

function Avatar({ letter, tone }: { letter: string; tone: "plain" | "signal" | "danger" }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        "mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
        tone === "danger" ? "bg-danger-soft text-danger-text" : tone === "signal" ? "bg-signal/15 text-signal-text" : "bg-surface-3 text-muted",
      )}
    >
      {letter}
    </span>
  );
}

/** A sent or scheduled email, two lines like a mail client: who + when, then subject - snippet. */
export function MailRow({ m, selected, onOpen, now }: { m: OutboxItem; selected: boolean; onOpen: () => void; now: number }) {
  const failed = m.status === "failed";
  const pending = m.status === "scheduled" || m.status === "sending";
  const who = recipients(m);
  return (
    <li>
      <button type="button" onClick={onOpen} aria-current={selected ? "true" : undefined} className={cx(row, rowState(selected))}>
        <Avatar letter={initial(who)} tone={failed ? "danger" : pending ? "signal" : "plain"} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex items-baseline gap-2">
            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-fg">
              <span className="font-normal text-subtle">To: </span>
              {who}
            </span>
            {m.source === "agent" ? <Bot className="size-3.5 shrink-0 self-center text-subtle" strokeWidth={2} aria-label="Sent by a task" /> : null}
            <span className={cx("shrink-0 text-xs tabular-nums", pending ? "text-signal-text" : "text-subtle")}>{mailTime(mailAt(m), now)}</span>
          </span>
          <span className="truncate text-sm">
            <span className="text-fg">{m.subject}</span>
            <span className="text-subtle"> - {snippet(m.body)}</span>
          </span>
          {failed || m.status === "cancelled" || pending ? (
            <span className={cx("inline-flex items-center gap-1 text-xs", failed ? "text-danger-text" : pending ? "text-signal-text" : "text-subtle")}>
              {failed ? <CircleAlert className="size-3" strokeWidth={2} aria-hidden="true" /> : pending ? <Clock className="size-3" strokeWidth={2} aria-hidden="true" /> : null}
              <span className="truncate">{failed ? `Not sent: ${m.error ?? "unknown error"}` : m.status === "sending" ? "Sending..." : pending ? "Scheduled" : "Cancelled"}</span>
            </span>
          ) : null}
        </span>
      </button>
    </li>
  );
}

/** A saved template: its name, then subject - the start of the body, and how many blanks it has. */
export function TemplateRow({ t, selected, onOpen, now }: { t: EmailTemplate; selected: boolean; onOpen: () => void; now: number }) {
  const blanks = templateFields(`${t.subject}\n${t.body}`).length;
  return (
    <li>
      <button type="button" onClick={onOpen} aria-current={selected ? "true" : undefined} className={cx(row, rowState(selected))}>
        <Avatar letter={initial(t.name)} tone="plain" />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex items-baseline gap-2">
            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-fg">{t.name}</span>
            <span className="shrink-0 text-xs tabular-nums text-subtle">{mailTime(t.updatedAt, now)}</span>
          </span>
          <span className="truncate text-sm">
            {t.subject ? <span className="text-fg">{t.subject}</span> : null}
            <span className="text-subtle">
              {t.subject ? " - " : ""}
              {snippet(t.body)}
            </span>
          </span>
          {blanks ? <span className="text-xs text-subtle">{blanks === 1 ? "1 blank to fill in" : `${blanks} blanks to fill in`}</span> : null}
        </span>
      </button>
    </li>
  );
}
