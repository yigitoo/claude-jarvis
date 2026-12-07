import { useMemo, useState, type FormEvent } from "react";
import { BookmarkPlus, Clock } from "lucide-react";
import { EmailAddressSchema, fillTemplate, templateFields, type EmailTemplate } from "@superskill/protocol";
import { cx } from "../../../shared/lib/cx";
import { Button } from "../../../shared/ui/Button";
import { Sheet } from "../../../shared/ui/Sheet";
import { Switch } from "../../../shared/ui/Switch";
import { TimePicker } from "../../../shared/ui/TimePicker";
import { sendTimeText, useEmailStatus, useEmailTemplates, useSendEmail } from "../hooks";
import { Field, field, splitAddresses } from "../../../shared/ui/fields";
import { TemplateSheet } from "./TemplateSheet";

const DAYS_AHEAD = 7;

function dayChoices(now: Date): { key: string; label: string; date: Date }[] {
  return Array.from({ length: DAYS_AHEAD }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    const label = i === 0 ? "Today" : i === 1 ? "Tomorrow" : d.toLocaleDateString(undefined, { weekday: "short", day: "numeric" });
    return { key: d.toDateString(), label, date: d };
  });
}

/** Local day + "HH:MM" -> ISO instant. */
function at(day: Date, time: string): Date {
  const [h, m] = time.split(":").map(Number);
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), h ?? 9, m ?? 0);
}

/**
 * Write an email and send it now or later from one of your accounts. You pressing Send is the approval, so
 * nothing else asks; a template fills the subject and body and asks for its {{fields}}.
 */
export function ComposeSheet({
  open,
  onClose,
  template,
  initial,
  defaultFrom,
}: {
  open: boolean;
  onClose: () => void;
  template?: EmailTemplate | null;
  /** Start from an earlier email (Send again): its recipients, subject and body. */
  initial?: { to: string[]; cc: string[]; subject: string; body: string };
  /** The account picked on the Email screen; absent = the default account. */
  defaultFrom?: string;
}) {
  const send = useSendEmail();
  const templates = useEmailTemplates().data ?? [];
  const accounts = useEmailStatus().data?.accounts ?? [];
  const [from, setFrom] = useState<string | null>(defaultFrom ?? null);
  const sender = accounts.find((a) => a.address === from) ?? accounts.find((a) => a.isDefault) ?? accounts[0];
  const [to, setTo] = useState(initial?.to.join(", ") ?? "");
  const [cc, setCc] = useState(initial?.cc.join(", ") ?? "");
  const [showCc, setShowCc] = useState(!!initial?.cc.length);
  const [subject, setSubject] = useState(template?.subject ?? initial?.subject ?? "");
  const [body, setBody] = useState(template?.body ?? initial?.body ?? "");
  const [values, setValues] = useState<Record<string, string>>({});
  const [later, setLater] = useState(false);
  const days = useMemo(() => dayChoices(new Date()), []);
  const [day, setDay] = useState(days[1]!.key);
  const [time, setTime] = useState("09:00");
  const [saving, setSaving] = useState(false);

  const fields = templateFields(`${subject}\n${body}`);
  const finalSubject = fillTemplate(subject, values).trim();
  const finalBody = fillTemplate(body, values);
  const missing = fields.filter((f) => !values[f]?.trim());
  const toList = splitAddresses(to);
  const ccList = splitAddresses(cc);
  const badAddress = [...toList, ...ccList].find((a) => !EmailAddressSchema.safeParse(a).success);
  const when = at(days.find((d) => d.key === day)?.date ?? new Date(), time);
  const tooSoon = later && when.getTime() < Date.now() + 60_000;
  const ready = toList.length > 0 && !badAddress && finalSubject && finalBody.trim() && missing.length === 0 && !tooSoon;

  const applyTemplate = (t: EmailTemplate) => {
    setSubject(t.subject);
    setBody(t.body);
    setValues({});
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    send.mutate(
      { to: toList, cc: ccList, subject: finalSubject, body: finalBody, ...(later ? { sendAt: when.toISOString() } : {}), ...(sender ? { from: sender.address } : {}) },
      { onSuccess: (m) => m.status !== "failed" && onClose() },
    );
  };

  return (
    <Sheet open={open} onClose={onClose} title="New email" description={`Sent from ${sender?.address ?? "your account"}. Scheduled mail goes out from this computer at the time you pick.`}>
      <form onSubmit={submit} className="flex flex-col gap-4 p-4">
        {accounts.length > 1 ? (
          <div role="radiogroup" aria-label="From" className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-muted">From</span>
            <div className="flex flex-wrap gap-1.5">
              {accounts.map((a) => {
                const on = a.id === sender?.id;
                return (
                  <button
                    key={a.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setFrom(a.address)}
                    className={cx("pressable max-w-full truncate rounded-full px-3 py-1.5 text-xs ring-1 transition-colors", on ? "bg-fg text-bg ring-fg" : "text-muted ring-line hover:text-fg hover:ring-line-strong")}
                  >
                    {a.address}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
        {templates.length ? (
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-muted">Start from a template</span>
            <div className="flex flex-wrap gap-1.5">
              {templates.map((t) => (
                <button key={t.id} type="button" onClick={() => applyTemplate(t)} className="pressable rounded-full px-3 py-1.5 text-xs text-muted ring-1 ring-line hover:text-fg hover:ring-line-strong">
                  {t.name}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        <Field label="To" error={badAddress ? `“${badAddress}” isn't an email address` : null} hint="Separate several with commas.">
          <div className="relative">
            <input data-autofocus className={cx(field, "pr-12")} type="email" multiple inputMode="email" autoComplete="email" value={to} onChange={(e) => setTo(e.target.value)} aria-invalid={badAddress ? true : undefined} placeholder="name@example.com" />
            {!showCc ? (
              <button type="button" onClick={() => setShowCc(true)} className="absolute inset-y-0 right-2 my-auto h-7 rounded px-2 text-xs text-muted hover:text-fg">
                Cc
              </button>
            ) : null}
          </div>
        </Field>
        {showCc ? (
          <Field label="Cc">
            <input className={field} type="email" multiple inputMode="email" value={cc} onChange={(e) => setCc(e.target.value)} />
          </Field>
        ) : null}
        <Field label="Subject">
          <input className={field} value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={300} />
        </Field>
        <Field label="Message">
          <textarea className={`${field} min-h-44 resize-y leading-relaxed`} value={body} onChange={(e) => setBody(e.target.value)} />
        </Field>

        {fields.length ? (
          <fieldset className="flex flex-col gap-3 rounded-lg p-3 ring-1 ring-line">
            <legend className="px-1 text-xs font-medium text-muted">Fill in the template</legend>
            {fields.map((f) => (
              <Field key={f} label={f}>
                <input className={field} value={values[f] ?? ""} onChange={(e) => setValues((v) => ({ ...v, [f]: e.target.value }))} />
              </Field>
            ))}
          </fieldset>
        ) : null}

        <Switch checked={later} onChange={setLater} label="Send later" description={later ? `Goes out ${sendTimeText(when.toISOString())}` : "Pick a day and time."} />
        {later ? (
          <div className="flex flex-col gap-3">
            <div role="radiogroup" aria-label="Day" className="flex flex-wrap gap-1.5">
              {days.map((d) => (
                <button
                  key={d.key}
                  type="button"
                  role="radio"
                  aria-checked={day === d.key}
                  onClick={() => setDay(d.key)}
                  className={cx("pressable rounded-full px-3 py-1.5 text-xs ring-1 transition-colors", day === d.key ? "bg-fg text-bg ring-fg" : "text-muted ring-line hover:text-fg")}
                >
                  {d.label}
                </button>
              ))}
            </div>
            <TimePicker label="Time" value={time} onChange={setTime} />
            {tooSoon ? <p className="text-xs text-danger-text">That time has passed; pick a later one.</p> : null}
          </div>
        ) : null}

        <div className="flex flex-col gap-2 pt-1">
          <div className="grid grid-cols-2 gap-2">
            <Button onClick={onClose}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={!ready} loading={send.isPending}>
              {later ? <Clock className="size-4" strokeWidth={2} aria-hidden="true" /> : null}
              {later ? "Schedule" : "Send"}
            </Button>
          </div>
          <button type="button" disabled={!body.trim()} onClick={() => setSaving(true)} className="pressable inline-flex h-9 items-center justify-center gap-1.5 rounded-md text-xs text-muted hover:text-fg disabled:opacity-40">
            <BookmarkPlus className="size-3.5" strokeWidth={2} aria-hidden="true" />
            Save as template
          </button>
        </div>
      </form>
      {saving ? <TemplateSheet open onClose={() => setSaving(false)} initial={{ subject, body }} /> : null}
    </Sheet>
  );
}
