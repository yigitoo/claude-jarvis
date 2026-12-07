import { useState, type CSSProperties } from "react";
import { Clock, FileText, Inbox, Mail, Pencil, Plus, Send } from "lucide-react";
import type { EmailTemplate, OutboxItem } from "@superskill/protocol";
import { useNow } from "../../../shared/hooks/useNow";
import { cx } from "../../../shared/lib/cx";
import { Button } from "../../../shared/ui/Button";
import { EmptyState } from "../../../shared/ui/EmptyState";
import { Notice } from "../../../shared/ui/Notice";
import { ScreenHeader } from "../../../shared/ui/ScreenHeader";
import { Skeleton } from "../../../shared/ui/Skeleton";
import { useEmailStatus, useEmailTemplates, useOutbox } from "../hooks";
import { mailAt, matches } from "../format";
import { ComposeSheet } from "./ComposeSheet";
import { ConnectEmailForm } from "./ConnectEmailForm";
import { MailRow, TemplateRow } from "./MailList";
import { MailRail, MailTabs, folderIcons, type FolderInfo, type MailFolder } from "./MailRail";
import { MessageView, NewTemplateView, TemplateView } from "./MailReader";
import { TemplateSheet } from "./TemplateSheet";
import { ALL, AccountSwitcher, sentFrom, useMailAccount } from "./AccountSwitcher";

type Selection = { kind: "mail"; id: string } | { kind: "template"; id: string; editing?: boolean } | { kind: "new-template"; draft?: { subject: string; body: string }; n: number } | null;
type Compose = { template?: EmailTemplate | null; initial?: { to: string[]; cc: string[]; subject: string; body: string }; n: number };

const isPending = (m: OutboxItem) => m.status === "scheduled" || m.status === "sending";
const newestFirst = (a: OutboxItem, b: OutboxItem) => Date.parse(mailAt(b)) - Date.parse(mailAt(a));
const soonestFirst = (a: OutboxItem, b: OutboxItem) => Date.parse(a.sendAt) - Date.parse(b.sendAt);

const LABELS: Record<MailFolder, string> = { sent: "Sent", scheduled: "Scheduled", templates: "Templates" };

/**
 * Mail sent as you, laid out like a mail client. Wide: folder rail | message list | reading pane.
 * Medium: an icon rail, and the reading pane takes the list's place. Phone: folder tabs over the
 * list, the message on its own with a back button, Compose as a floating button. The layout follows
 * the pane's own width (container queries), so it also fits beside the app's sidebar.
 */
export function EmailScreen() {
  const status = useEmailStatus();
  const outbox = useOutbox();
  const templatesQ = useEmailTemplates();
  const now = useNow(30_000);
  const [folder, setFolder] = useState<MailFolder>("sent");
  const [sel, setSel] = useState<Selection>(null);
  const [q, setQ] = useState("");
  const [compose, setCompose] = useState<Compose | null>(null);
  const [saveDraft, setSaveDraft] = useState<{ subject: string; body: string } | null>(null);

  const configured = status.data?.configured;
  const accountList = status.data?.accounts ?? [];
  const [account, setAccount] = useMailAccount(accountList);
  // One account picked: only the mail it sent or will send (templates belong to every account).
  const items = (outbox.data ?? []).filter((m) => account === ALL || sentFrom(m, accountList) === account);
  const templates = templatesQ.data ?? [];
  const pending = items.filter(isPending).sort(soonestFirst);
  const sent = items.filter((m) => !isPending(m)).sort(newestFirst);

  const folders: FolderInfo[] = [
    { id: "sent", label: LABELS.sent, icon: folderIcons.sent, count: sent.length },
    { id: "scheduled", label: LABELS.scheduled, icon: folderIcons.scheduled, count: pending.length },
    { id: "templates", label: LABELS.templates, icon: folderIcons.templates, count: templates.length },
  ];

  const mailList = (folder === "scheduled" ? pending : sent).filter((m) => matches(q, m.subject, m.body, ...m.to, ...m.cc));
  const templateList = templates.filter((t) => matches(q, t.name, t.subject, t.body));
  const listQuery = folder === "templates" ? templatesQ : outbox;

  const openFolder = (f: MailFolder) => {
    setFolder(f);
    setSel(null);
  };
  const openCompose = (c: Omit<Compose, "n"> = {}) => setCompose({ ...c, n: Date.now() });
  const newTemplate = (draft?: { subject: string; body: string }) => {
    setFolder("templates");
    setSel({ kind: "new-template", draft, n: Date.now() });
  };

  const selMail = sel?.kind === "mail" ? items.find((m) => m.id === sel.id) : undefined;
  const selTemplate = sel?.kind === "template" ? templates.find((t) => t.id === sel.id) : undefined;
  const open = !!(selMail || selTemplate || sel?.kind === "new-template");
  const back = () => setSel(null);

  return (
    // A full-width page: the header lines up with the rail instead of the centred reading column.
    <div className="flex min-h-0 flex-1 flex-col" style={{ "--page-w": "100%" } as CSSProperties}>
      {/* On a phone the open message has its own bar with back, so the screen header steps aside. */}
      <div className={open ? "hidden wide:contents" : "contents"}>
        <ScreenHeader
          title="Email"
          backHref={null}
          subtitle={accountList.length > 1 ? <AccountSwitcher accounts={accountList} value={account} onChange={(a) => { setAccount(a); setSel(null); }} /> : (status.data?.address ?? undefined)}
          find={configured ? { label: `Search ${LABELS[folder].toLowerCase()}`, placeholder: `Search ${LABELS[folder].toLowerCase()}`, value: q, onChange: setQ } : undefined}
        />
      </div>

      {status.isError ? (
        <div className="page-x pt-4">
          <Notice tone="danger" title="Couldn't reach email" action={<Button size="sm" onClick={() => void status.refetch()}>Try again</Button>}>
            {status.error.message}
          </Notice>
        </div>
      ) : null}
      {status.isPending ? (
        <div className="page-x pt-4">
          <Skeleton className="h-40 rounded-lg" />
        </div>
      ) : null}
      {status.data && !configured ? (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="page-x flex flex-col gap-6 pt-4 pb-8">
            <EmptyState icon={Mail} title="Send email as you">
              Write and schedule mail from your phone, keep templates, and let tasks draft emails that you approve before they go.
            </EmptyState>
            <div className="mx-auto w-full max-w-md rounded-lg bg-surface p-5 shadow-card">
              <ConnectEmailForm />
            </div>
          </div>
        </div>
      ) : null}

      {configured ? (
        <div className="@container min-h-0 flex-1">
          <div className="flex h-full min-h-0 @2xl:pr-3 @2xl:pb-3">
            <MailRail folders={folders} folder={folder} onFolder={openFolder} onCompose={() => openCompose()} />

            <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden @2xl:rounded-xl @2xl:bg-surface @2xl:shadow-card @2xl:ring-1 @2xl:ring-line">
              {/* The list: always on wide panes, hidden behind the open item below that. */}
              <section aria-label={LABELS[folder]} className={cx("relative min-h-0 min-w-0 flex-col @4xl:flex @4xl:w-80 @4xl:shrink-0 @4xl:border-r @4xl:border-line @6xl:w-96", open ? "hidden" : "flex flex-1 @4xl:flex-none")}>
                <MailTabs folders={folders} folder={folder} onFolder={openFolder} />
                <div className="hidden h-12 shrink-0 items-center justify-between gap-2 border-b border-line px-4 @2xl:flex">
                  <h2 className="text-sm font-semibold">
                    {LABELS[folder]}
                    {q ? <span className="font-normal text-subtle"> - matching "{q}"</span> : null}
                  </h2>
                  {folder === "templates" ? (
                    <Button size="sm" variant="ghost" onClick={() => newTemplate()}>
                      <Plus className="size-4" strokeWidth={2} aria-hidden="true" />
                      New template
                    </Button>
                  ) : (
                    <span className="text-xs tabular-nums text-subtle">{(folder === "scheduled" ? pending : sent).length}</span>
                  )}
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto pb-24 @2xl:pb-0">
                  {listQuery.isError ? (
                    <div className="p-4">
                      <Notice tone="danger" title="Couldn't load this folder" action={<Button size="sm" onClick={() => void listQuery.refetch()}>Try again</Button>}>
                        {listQuery.error.message}
                      </Notice>
                    </div>
                  ) : listQuery.isPending ? (
                    <div className="flex flex-col gap-2 p-4">
                      {[0, 1, 2, 3].map((i) => (
                        <Skeleton key={i} className="h-14 rounded-md" />
                      ))}
                    </div>
                  ) : folder === "templates" ? (
                    templateList.length ? (
                      <ul>
                        {folder === "templates" && !q ? (
                          <li className="@2xl:hidden">
                            <button type="button" onClick={() => newTemplate()} className="flex w-full items-center gap-3 border-b border-line/70 px-4 py-3 text-left text-sm text-muted hover:bg-surface-2/70 hover:text-fg">
                              <span className="inline-flex size-8 items-center justify-center rounded-full border border-dashed border-line-strong">
                                <Plus className="size-4" strokeWidth={2} aria-hidden="true" />
                              </span>
                              New template
                            </button>
                          </li>
                        ) : null}
                        {templateList.map((t) => (
                          <TemplateRow key={t.id} t={t} now={now} selected={sel?.kind === "template" && sel.id === t.id} onOpen={() => setSel({ kind: "template", id: t.id })} />
                        ))}
                      </ul>
                    ) : (
                      <EmptyState compact icon={FileText} title={q ? "No templates match" : "No templates yet"} action={q ? undefined : <Button size="sm" onClick={() => newTemplate()}>New template</Button>}>
                        {q ? "Try other words." : <>Save emails you write often. Words like {"{{name}}"} become blanks you fill in each time.</>}
                      </EmptyState>
                    )
                  ) : mailList.length ? (
                    <ul>
                      {mailList.map((m) => (
                        <MailRow key={m.id} m={m} now={now} selected={sel?.kind === "mail" && sel.id === m.id} onOpen={() => setSel({ kind: "mail", id: m.id })} />
                      ))}
                    </ul>
                  ) : (
                    <EmptyState compact icon={folder === "scheduled" ? Clock : Send} title={q ? "Nothing matches" : folder === "scheduled" ? "Nothing scheduled" : "Nothing sent yet"}>
                      {q ? "Try other words." : folder === "scheduled" ? "Pick Send later in Compose and the email waits here until its time." : "Mail you send from Jarvis, or that a task sends after you approve it, shows up here."}
                    </EmptyState>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => openCompose()}
                  className="pressable absolute right-4 bottom-[calc(env(safe-area-inset-bottom)+1rem)] inline-flex h-14 items-center gap-2.5 rounded-2xl bg-signal-soft px-5 text-sm font-semibold text-fg shadow-card ring-1 ring-line @2xl:hidden"
                >
                  <Pencil className="size-4.5" strokeWidth={1.75} aria-hidden="true" />
                  Compose
                </button>
              </section>

              {/* The reading pane: beside the list on wide panes, on its own below that. */}
              <section aria-label="Reading pane" className={cx("min-h-0 min-w-0 flex-1 flex-col", open ? "flex" : "hidden @4xl:flex")}>
                {selMail ? (
                  <MessageView
                    key={selMail.id}
                    m={selMail}
                    now={now}
                    onBack={back}
                    backLabel={LABELS[folder]}
                    onSendAgain={() => openCompose({ initial: { to: selMail.to, cc: selMail.cc, subject: selMail.subject, body: selMail.body } })}
                    onSaveTemplate={() => setSaveDraft({ subject: selMail.subject, body: selMail.body })}
                  />
                ) : selTemplate && sel?.kind === "template" ? (
                  <TemplateView
                    key={selTemplate.id}
                    t={selTemplate}
                    editing={!!sel.editing}
                    onEdit={() => setSel({ kind: "template", id: selTemplate.id, editing: true })}
                    onDoneEditing={() => setSel({ kind: "template", id: selTemplate.id })}
                    onBack={back}
                    onUse={() => openCompose({ template: selTemplate })}
                    onDeleted={back}
                  />
                ) : sel?.kind === "new-template" ? (
                  <NewTemplateView key={sel.n} initialDraft={sel.draft} onBack={back} onSaved={(t) => setSel({ kind: "template", id: t.id })} />
                ) : (
                  <div className="m-auto flex flex-col items-center gap-2 p-8 text-center">
                    <Inbox className="size-10 text-subtle/70" strokeWidth={1.25} aria-hidden="true" />
                    <p className="text-sm text-muted">{folder === "templates" ? "Pick a template to read, use or edit it." : "Pick an email to read it."}</p>
                  </div>
                )}
              </section>
            </div>
          </div>
        </div>
      ) : null}

      {compose ? <ComposeSheet key={compose.n} open onClose={() => setCompose(null)} template={compose.template} initial={compose.initial} defaultFrom={account === ALL ? undefined : account} /> : null}
      {saveDraft ? <TemplateSheet open onClose={() => setSaveDraft(null)} initial={saveDraft} /> : null}
    </div>
  );
}
