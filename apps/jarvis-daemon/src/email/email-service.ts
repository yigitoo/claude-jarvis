import { existsSync, readFileSync, rmSync } from "node:fs";
import { z } from "zod";
import {
  EMAIL_PROVIDERS,
  EmailDraftSchema,
  type EmailAccount,
  EmailTemplateSchema,
  OutboxItemSchema,
  SaveEmailTemplateRequestSchema,
  type ConfigureEmailRequest,
  type EmailDraft,
  type EmailStatus,
  type EmailTemplate,
  type OutboxItem,
  type SaveEmailTemplateRequest,
  ConfigureEmailRequestSchema,
} from "@superskill/protocol";
import type { ConfigStore } from "../config/config.js";
import { ServiceError, ProblemCode, notFound } from "../errors.js";
import { isoAt, systemClock, type Clock } from "../util/clock.js";
import { readJson, writeFileAtomic, writeJson, readJsonChecked } from "../util/fs.js";
import { newId as defaultNewId, type IdGenerator } from "../util/id.js";
import { GMAIL_SMTP, SmtpError, sendSmtp, verifySmtp, type OutgoingMail, type SmtpServer } from "./smtp.js";

type AccountConfig = EmailAccount;
const SecretsSchema = z.record(z.string(), z.string());

/** How often due scheduled mail is looked for; it goes out within this of its time. */
export const EMAIL_TICK_MS = 15_000;
/** Sent, failed and cancelled mail kept in the outbox list. */
const HISTORY_KEEP = 50;
const MAX_AHEAD_MS = 366 * 24 * 3600_000;
/** Mail waiting to go out at once; past this a runaway task or script is refused. */
export const MAX_SCHEDULED = 200;

const isPending = (x: OutboxItem) => x.status === "scheduled" || x.status === "sending";

/** Drops the oldest finished mail past HISTORY_KEEP, in place. */
function trimHistory(s: Store): void {
  const done = s.outbox.filter((x) => !isPending(x));
  if (done.length <= HISTORY_KEEP) return;
  const drop = new Set(done.sort((a, b) => a.createdAt.localeCompare(b.createdAt)).slice(0, done.length - HISTORY_KEEP).map((x) => x.id));
  s.outbox = s.outbox.filter((x) => !drop.has(x.id));
}

const StoreSchema = z.object({
  outbox: z.array(OutboxItemSchema).default([]),
  templates: z.array(EmailTemplateSchema).default([]),
});
type Store = z.infer<typeof StoreSchema>;

export interface EmailDeps {
  config: ConfigStore;
  clock?: Clock;
  newId?: IdGenerator;
  send?: (server: SmtpServer, mail: OutgoingMail) => Promise<string>;
  verify?: (server: SmtpServer) => Promise<void>;
  onSent?: (item: OutboxItem) => void;
  log?: (line: string) => void;
}

const unconfigured = (): ServiceError => new ServiceError(409, ProblemCode.conflict, "Email isn't set up", "Add an email account in Settings › Email first.");
const unknownSender = (address: string): ServiceError =>
  new ServiceError(422, ProblemCode.validation, "Unknown sender", `${address} is not one of your email accounts. Add it in Settings › Email, or leave "from" empty to use the default.`);

/**
 * Sending mail as the person: one or more SMTP accounts (Gmail, Outlook, iCloud, Yandex, Zoho or
 * any server) with passwords kept in an owner-only file, an outbox that holds scheduled mail until
 * its time, and saved templates. Nothing here decides
 * whether a send is allowed: the app's Send button is the person's own action, and a task's
 * send_email call has already passed a phone approval before it gets here.
 */
export class EmailService {
  private timer: ReturnType<typeof setInterval> | null = null;
  private sending = false;
  private readonly clock: Clock;
  private readonly newId: IdGenerator;
  private readonly sendMail: (server: SmtpServer, mail: OutgoingMail) => Promise<string>;
  private readonly verifyMail: (server: SmtpServer) => Promise<void>;

  constructor(private readonly d: EmailDeps) {
    this.clock = d.clock ?? systemClock;
    this.newId = d.newId ?? defaultNewId;
    this.sendMail = d.send ?? ((s, m) => sendSmtp(s, m));
    this.verifyMail = d.verify ?? ((s) => verifySmtp(s));
  }

  private get paths() {
    return this.d.config.paths;
  }

  private read(): Store {
    return readJsonChecked<Store>(this.paths.emailStore, StoreSchema, { outbox: [], templates: [] }, (m) => this.d.log?.(`email: ${m}`));
  }

  private write(s: Store): void {
    writeJson(this.paths.emailStore, s);
  }

  private update<T>(fn: (s: Store) => T): T {
    const s = this.read();
    const out = fn(s);
    this.write(s);
    return out;
  }

  // ---------- accounts ----------

  private secrets(): Record<string, string> {
    const parsed = SecretsSchema.safeParse(readJson<unknown>(this.paths.emailSecrets, {}));
    return parsed.success ? parsed.data : {};
  }

  private writeSecrets(next: Record<string, string>): void {
    writeJson(this.paths.emailSecrets, next);
  }

  /** The one Gmail account of the first version (email + email.secret) becomes an account. */
  private migrate(): void {
    const cfg = this.d.config.get();
    if (!cfg.email || cfg.emailAccounts.length) return;
    const legacy = cfg.email;
    const pass = existsSync(this.paths.emailSecret) ? readFileSync(this.paths.emailSecret, "utf8").trim() : "";
    const id = this.newId("acct");
    if (pass) this.writeSecrets({ ...this.secrets(), [id]: pass });
    this.d.config.update((c) => {
      if (pass) c.emailAccounts = [{ id, address: legacy.address, fromName: legacy.fromName, provider: "gmail", ...GMAIL_SMTP, username: legacy.address, isDefault: true }];
      c.email = null;
    });
    rmSync(this.paths.emailSecret, { force: true });
  }

  /** Accounts that have a saved password, the default first. */
  accounts(): AccountConfig[] {
    this.migrate();
    const secrets = this.secrets();
    const list = this.d.config.get().emailAccounts.filter((a) => secrets[a.id]);
    // Exactly one default, even if the file was edited by hand.
    const def = list.find((a) => a.isDefault) ?? list[0];
    return list.map((a) => ({ ...a, isDefault: a === def })).sort((a, b) => Number(b.isDefault) - Number(a.isDefault));
  }

  status(): EmailStatus {
    const accounts = this.accounts();
    const def = accounts[0];
    return { configured: !!def, address: def?.address ?? null, fromName: def?.fromName ?? null, accounts };
  }

  /** The account that sends from `address` (any case), or the default one. */
  private account(address?: string | null): AccountConfig {
    const accounts = this.accounts();
    if (!accounts.length) throw unconfigured();
    if (!address) return accounts[0]!;
    const a = accounts.find((x) => x.address.toLowerCase() === address.toLowerCase());
    if (!a) throw unknownSender(address);
    return a;
  }

  private server(a: AccountConfig): SmtpServer {
    const pass = this.secrets()[a.id];
    if (!pass) throw unconfigured();
    return { host: a.host, port: a.port, security: a.security, user: a.username, pass };
  }

  /** Adds an account (or updates the one with this address). Signs in once; only a working password is saved. */
  async configure(input: ConfigureEmailRequest): Promise<EmailStatus> {
    const req = ConfigureEmailRequestSchema.parse(input);
    const preset = req.provider === "custom" ? null : EMAIL_PROVIDERS[req.provider];
    const raw = (req.password ?? req.appPassword)!;
    // App passwords are shown in groups ("abcd efgh ..."); a normal password keeps its spaces.
    const pass = preset?.password === "app" ? raw.replace(/\s+/g, "") : raw;
    const host = req.host ?? preset!.host;
    const port = req.port ?? preset!.port;
    const security = req.security ?? preset?.security ?? (port === 465 ? "tls" : "starttls");
    const username = req.username ?? req.address;
    const label = preset?.label ?? host;
    try {
      await this.verifyMail({ host, port, security, user: username, pass });
    } catch (err) {
      const refusedLogin = err instanceof SmtpError && (err.code === 535 || err.code === 534);
      const why = !refusedLogin
        ? (err as Error).message
        : preset?.password === "app"
          ? `${label} refused the address or password. ${label} only accepts an app password over SMTP, not your normal password${preset.passwordUrl ? ` (${preset.passwordUrl})` : ""}.`
          : `${label} refused the address or password. Check them, and the sign-in name if your host uses a separate one.`;
      throw new ServiceError(422, ProblemCode.validation, `Couldn't sign in to ${label}`, why);
    }
    this.migrate();
    const existing = this.d.config.get().emailAccounts.find((a) => a.address.toLowerCase() === req.address.toLowerCase());
    const id = existing?.id ?? this.newId("acct");
    this.writeSecrets({ ...this.secrets(), [id]: pass });
    this.d.config.update((cfg) => {
      const hasDefault = cfg.emailAccounts.some((a) => a.isDefault && a.id !== id);
      const next: AccountConfig = { id, address: req.address, fromName: req.fromName?.trim() || null, provider: req.provider, host, port, security, username, isDefault: existing?.isDefault ?? !hasDefault };
      cfg.emailAccounts = existing ? cfg.emailAccounts.map((a) => (a.id === id ? next : a)) : [...cfg.emailAccounts, next];
    });
    return this.status();
  }

  removeAccount(id: string): EmailStatus {
    const was = this.d.config.get().emailAccounts.find((a) => a.id === id);
    if (!was) throw notFound(`Email account ${id}`);
    const { [id]: _gone, ...rest } = this.secrets();
    this.writeSecrets(rest);
    this.d.config.update((cfg) => {
      cfg.emailAccounts = cfg.emailAccounts.filter((a) => a.id !== id);
      if (was.isDefault && cfg.emailAccounts[0]) cfg.emailAccounts[0].isDefault = true;
    });
    return this.status();
  }

  setDefault(id: string): EmailStatus {
    if (!this.d.config.get().emailAccounts.some((a) => a.id === id)) throw notFound(`Email account ${id}`);
    this.d.config.update((cfg) => {
      for (const a of cfg.emailAccounts) a.isDefault = a.id === id;
    });
    return this.status();
  }

  /** Removes every account and its password. */
  disconnect(): void {
    rmSync(this.paths.emailSecrets, { force: true });
    rmSync(this.paths.emailSecret, { force: true });
    this.d.config.update((cfg) => {
      cfg.email = null;
      cfg.emailAccounts = [];
    });
  }

  // ---------- outbox ----------

  outbox(): OutboxItem[] {
    return this.read().outbox.sort((a, b) => {
      const pending = (x: OutboxItem) => (x.status === "scheduled" || x.status === "sending" ? 0 : 1);
      return pending(a) - pending(b) || (pending(a) === 0 ? a.sendAt.localeCompare(b.sendAt) : b.createdAt.localeCompare(a.createdAt));
    });
  }

  /** Queues a mail (now, or at sendAt) and, when it is due, sends it before returning. */
  async submit(input: EmailDraft, source: OutboxItem["source"], taskId: string | null = null): Promise<OutboxItem> {
    const draft = EmailDraftSchema.parse(input);
    const sender = this.account(draft.from); // fail before queueing: no account, or not one of yours
    const now = this.clock.now();
    const at = draft.sendAt ? Date.parse(draft.sendAt) : now;
    if (at - now > MAX_AHEAD_MS) throw new ServiceError(422, ProblemCode.validation, "Too far ahead", "Schedule mail at most a year ahead.");
    const item: OutboxItem = {
      id: this.newId("mail"),
      from: sender.address,
      to: draft.to,
      cc: draft.cc,
      subject: draft.subject,
      body: draft.body,
      status: "scheduled",
      sendAt: isoAt(Math.max(at, now)),
      sentAt: null,
      error: null,
      createdAt: isoAt(now),
      source,
      taskId,
    };
    this.update((s) => {
      if (s.outbox.filter(isPending).length >= MAX_SCHEDULED) {
        throw new ServiceError(409, ProblemCode.conflict, "Outbox full", `${MAX_SCHEDULED} mails are already waiting to go out. Cancel some first.`);
      }
      s.outbox.push(item);
    });
    // A tick may have claimed it first; then that send is the one, and this returns it queued.
    if (at <= now) return (await this.deliver(item.id)) ?? item;
    return item;
  }

  cancel(id: string): OutboxItem {
    return this.update((s) => {
      const item = s.outbox.find((x) => x.id === id);
      if (!item) throw notFound(`Mail ${id}`);
      if (item.status !== "scheduled") throw new ServiceError(409, ProblemCode.conflict, "Already sent", "Only scheduled mail can be cancelled.");
      item.status = "cancelled";
      trimHistory(s);
      return { ...item };
    });
  }

  /** Sends a failed mail again, now, from the same account. */
  async retry(id: string): Promise<OutboxItem> {
    const now = this.clock.now();
    const item = this.update((s) => {
      const m = s.outbox.find((x) => x.id === id);
      if (!m) throw notFound(`Mail ${id}`);
      if (m.status !== "failed") throw new ServiceError(409, ProblemCode.conflict, "Not failed", "Only mail that failed can be sent again.");
      if (s.outbox.filter(isPending).length >= MAX_SCHEDULED) {
        throw new ServiceError(409, ProblemCode.conflict, "Outbox full", `${MAX_SCHEDULED} mails are already waiting to go out. Cancel some first.`);
      }
      Object.assign(m, { status: "scheduled", sendAt: isoAt(now), error: null });
      return { ...m };
    });
    return (await this.deliver(item.id)) ?? item;
  }

  private patch(id: string, p: Partial<OutboxItem>): OutboxItem {
    return this.update((s) => {
      const item = s.outbox.find((x) => x.id === id);
      if (!item) throw notFound(`Mail ${id}`);
      Object.assign(item, p);
      trimHistory(s);
      return { ...item };
    });
  }

  /** Moves a mail to "sending" only if it is still scheduled (it may have been cancelled meanwhile). */
  private claim(id: string): OutboxItem | null {
    return this.update((s) => {
      const item = s.outbox.find((x) => x.id === id);
      if (!item || item.status !== "scheduled") return null;
      item.status = "sending";
      return { ...item };
    });
  }

  private async deliver(id: string): Promise<OutboxItem | null> {
    const item = this.claim(id);
    if (!item) return null;
    try {
      // The account named when it was queued; mail from before accounts goes from the default.
      const a = this.account(item.from);
      await this.sendMail(this.server(a), { from: a.address, fromName: a.fromName, to: item.to, cc: item.cc, subject: item.subject, text: item.body });
      const sent = this.patch(id, { status: "sent", sentAt: isoAt(this.clock.now()), error: null });
      this.d.onSent?.(sent);
      return sent;
    } catch (err) {
      return this.patch(id, { status: "failed", error: (err as Error).message });
    }
  }

  /** Sends every scheduled mail whose time has come. */
  async tick(): Promise<void> {
    if (this.sending) return;
    this.sending = true;
    try {
      const now = this.clock.now();
      for (const m of this.read().outbox.filter((x) => x.status === "scheduled" && Date.parse(x.sendAt) <= now)) {
        const r = await this.deliver(m.id);
        if (r?.status === "failed") this.d.log?.(`email: ${m.id} failed: ${r.error}`);
      }
    } catch (err) {
      this.d.log?.(`email: tick failed: ${(err as Error).message}`);
    } finally {
      this.sending = false;
    }
  }

  start(): void {
    if (this.timer) return;
    // Mail left "sending" by a crash goes out again rather than being lost silently.
    this.update((s) => {
      for (const m of s.outbox) if (m.status === "sending") m.status = "scheduled";
    });
    this.timer = setInterval(() => void this.tick(), EMAIL_TICK_MS);
    this.timer.unref?.();
    void this.tick();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  // ---------- templates ----------

  templates(): EmailTemplate[] {
    return this.read().templates.sort((a, b) => a.name.localeCompare(b.name));
  }

  saveTemplate(input: SaveEmailTemplateRequest, id?: string): EmailTemplate {
    const req = SaveEmailTemplateRequestSchema.parse(input);
    return this.update((s) => {
      const at = isoAt(this.clock.now());
      if (id) {
        const t = s.templates.find((x) => x.id === id);
        if (!t) throw notFound(`Template ${id}`);
        Object.assign(t, req, { updatedAt: at });
        return { ...t };
      }
      const t: EmailTemplate = { id: this.newId("tpl"), ...req, updatedAt: at };
      s.templates.push(t);
      return t;
    });
  }

  deleteTemplate(id: string): void {
    this.update((s) => {
      const before = s.templates.length;
      s.templates = s.templates.filter((t) => t.id !== id);
      if (s.templates.length === before) throw notFound(`Template ${id}`);
    });
  }
}
