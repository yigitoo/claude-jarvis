import { useState } from "react";
import { Bot, CircleAlert, Clock, Ellipsis, FileText, Mail, Pencil, Plus, Send, Trash2 } from "lucide-react";
import type { EmailTemplate, OutboxItem } from "@superskill/protocol";
import { useNow } from "../../../shared/hooks/useNow";
import { relative } from "../../../shared/lib/format";
import { cx } from "../../../shared/lib/cx";
import { Button } from "../../../shared/ui/Button";
import { EmptyState } from "../../../shared/ui/EmptyState";
import { Menu } from "../../../shared/ui/Menu";
import { Notice } from "../../../shared/ui/Notice";
import { ScreenHeader } from "../../../shared/ui/ScreenHeader";
import { SectionHeader } from "../../../shared/ui/SectionHeader";
import { Skeleton } from "../../../shared/ui/Skeleton";
import { sendTimeText, useCancelEmail, useRetryEmail, useEmailStatus, useEmailTemplates, useOutbox, useTemplateMutations } from "../hooks";
import { ComposeSheet } from "./ComposeSheet";
import { ConnectEmailForm } from "./ConnectEmailForm";
import { TemplateSheet } from "./TemplateSheet";
import { deleteAfterConfirm } from "../../../shared/ui/confirmDelete";

function OutboxRow({ m, now }: { m: OutboxItem; now: number }) {
  const cancel = useCancelEmail();
  const retry = useRetryEmail();
  const scheduled = m.status === "scheduled";
  const Icon = m.status === "failed" ? CircleAlert : scheduled ? Clock : Send;
  const meta =
    m.status === "scheduled"
      ? `Goes out ${sendTimeText(m.sendAt)}`
      : m.status === "sent"
        ? `Sent ${relative(m.sentAt ?? m.sendAt, now)}`
        : m.status === "failed"
          ? `Failed: ${m.error ?? "unknown error"}`
          : m.status === "cancelled"
            ? "Cancelled"
            : "Sending…";
  return (
    <li className="flex items-start gap-3 rounded-lg px-3 py-3 hover:bg-surface-2/60">
      <span className={cx("mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-lg", scheduled ? "bg-signal/15 text-signal-text" : m.status === "failed" ? "bg-danger/10 text-danger" : "bg-surface-2 text-muted")}>
        <Icon className="size-4" strokeWidth={1.75} aria-hidden="true" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-sm font-medium">{m.subject}</span>
          {m.source === "agent" ? <Bot className="size-3.5 shrink-0 text-subtle" strokeWidth={2} aria-label="Sent by a task" /> : null}
        </span>
        <span className="truncate text-xs text-muted">To {[...m.to, ...m.cc].join(", ")}</span>
        <span className={cx("truncate pt-0.5 text-xs", m.status === "failed" ? "text-danger-text" : "text-subtle")}>{meta}</span>
      </span>
      {scheduled ? (
        <Button size="sm" onClick={() => cancel.mutate(m.id)} loading={cancel.isPending}>
          Cancel
        </Button>
      ) : m.status === "failed" ? (
        <Button size="sm" onClick={() => retry.mutate(m.id)} loading={retry.isPending}>
          Try again
        </Button>
      ) : null}
    </li>
  );
}

function TemplateRow({ t, onUse, onEdit }: { t: EmailTemplate; onUse: () => void; onEdit: () => void }) {
  const { remove } = useTemplateMutations();
  return (
    <li className="flex items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-surface-2/60">
      <FileText className="size-4.5 shrink-0 text-muted" strokeWidth={1.75} aria-hidden="true" />
      <button type="button" onClick={onUse} className="flex min-w-0 flex-1 flex-col text-left">
        <span className="truncate text-sm font-medium">{t.name}</span>
        <span className="truncate text-xs text-muted">{t.subject || t.body.split("\n")[0]}</span>
      </button>
      <Menu
        label={`More for ${t.name}`}
        placement="down"
        items={[
          { label: "Write with it", icon: Send, onSelect: onUse },
          { label: "Edit", icon: Pencil, onSelect: onEdit },
          { label: "Delete", icon: Trash2, tone: "danger", onSelect: () => deleteAfterConfirm({ title: `Delete the "${t.name}" template?` }, () => remove.mutate(t)) },
        ]}
        trigger={<Ellipsis className="size-4.5" strokeWidth={2} aria-hidden="true" />}
        triggerClassName="pressable inline-flex size-11 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-fg pointer-fine:size-8"
      />
    </li>
  );
}

/** Mail sent as you: write now or schedule, saved templates, and what tasks sent after you approved. */
export function EmailScreen() {
  const status = useEmailStatus();
  const outbox = useOutbox();
  const templatesQ = useEmailTemplates();
  const templates = templatesQ.data ?? [];
  const now = useNow(30_000);
  const [compose, setCompose] = useState<{ template: EmailTemplate | null } | null>(null);
  const [tpl, setTpl] = useState<{ editing: EmailTemplate | null } | null>(null);
  const configured = status.data?.configured;
  const items = outbox.data ?? [];
  const pending = items.filter((m) => m.status === "scheduled" || m.status === "sending");
  const history = items.filter((m) => !pending.includes(m));

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ScreenHeader
        title="Email"
        backHref={null}
        subtitle={status.data?.address ?? undefined}
        actions={
          configured ? (
            <Button size="sm" variant="primary" onClick={() => setCompose({ template: null })}>
              <Plus className="size-4" strokeWidth={2} aria-hidden="true" />
              New email
            </Button>
          ) : undefined
        }
      />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="page-x flex w-full flex-col gap-7 pt-4 pb-8">
          {status.isError ? <Notice tone="danger" title="Couldn't reach email" action={<Button size="sm" onClick={() => void status.refetch()}>Try again</Button>}>{status.error.message}</Notice> : null}
          {status.isPending ? <Skeleton className="h-40 rounded-lg" /> : null}
          {status.data && !configured ? (
            <div className="flex flex-col gap-6">
              <EmptyState icon={Mail} title="Send email as you">
                Write and schedule mail from your phone, keep templates, and let tasks draft emails that you approve before they go.
              </EmptyState>
              <div className="mx-auto w-full max-w-md rounded-lg bg-surface p-5 shadow-card">
                <ConnectEmailForm />
              </div>
            </div>
          ) : null}
          {configured ? (
            <>
              {pending.length ? (
                <section aria-label="Scheduled" className="flex flex-col gap-1">
                  <SectionHeader count={pending.length}>Scheduled</SectionHeader>
                  <ul className="-mx-3 flex flex-col">
                    {pending.map((m) => (
                      <OutboxRow key={m.id} m={m} now={now} />
                    ))}
                  </ul>
                </section>
              ) : null}
              <section aria-label="Templates" className="flex flex-col gap-1">
                <div className="flex items-center justify-between">
                  <SectionHeader count={templates.length || undefined}>Templates</SectionHeader>
                  <button type="button" onClick={() => setTpl({ editing: null })} className="pressable inline-flex h-11 items-center gap-1 rounded-md px-2 text-xs text-muted hover:text-fg pointer-fine:h-8">
                    <Plus className="size-3.5" strokeWidth={2} aria-hidden="true" />
                    New
                  </button>
                </div>
                {templatesQ.isError ? (
                  <Notice tone="danger" title="Couldn't load templates" action={<Button size="sm" onClick={() => void templatesQ.refetch()}>Try again</Button>}>{templatesQ.error.message}</Notice>
                ) : templates.length ? (
                  <ul className="-mx-3 flex flex-col">
                    {templates.map((t) => (
                      <TemplateRow key={t.id} t={t} onUse={() => setCompose({ template: t })} onEdit={() => setTpl({ editing: t })} />
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted">Save emails you write often. Words like {"{{name}}"} become blanks you fill in each time.</p>
                )}
              </section>
              <section aria-label="Sent" className="flex flex-col gap-1">
                <SectionHeader count={history.length || undefined}>Sent</SectionHeader>
                {outbox.isError ? (
                  <Notice tone="danger" title="Couldn't load sent mail" action={<Button size="sm" onClick={() => void outbox.refetch()}>Try again</Button>}>{outbox.error.message}</Notice>
                ) : outbox.isPending ? (
                  <Skeleton className="h-24 rounded-lg" />
                ) : history.length ? (
                  <ul className="-mx-3 flex flex-col">
                    {history.map((m) => (
                      <OutboxRow key={m.id} m={m} now={now} />
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted">Nothing sent from Jarvis yet.</p>
                )}
              </section>
            </>
          ) : null}
        </div>
      </div>
      {compose ? <ComposeSheet key={compose.template?.id ?? "blank"} open onClose={() => setCompose(null)} template={compose.template} /> : null}
      {tpl ? <TemplateSheet key={tpl.editing?.id ?? "new"} open onClose={() => setTpl(null)} editing={tpl.editing} /> : null}
    </div>
  );
}
