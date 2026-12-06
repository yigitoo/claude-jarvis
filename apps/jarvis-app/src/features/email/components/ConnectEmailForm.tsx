import { useState, type FormEvent } from "react";
import { ExternalLink } from "lucide-react";
import { EMAIL_PROVIDERS, EmailAddressSchema, type EmailProvider, type SmtpSecurity } from "@superskill/protocol";
import { cx } from "../../../shared/lib/cx";
import { Button } from "../../../shared/ui/Button";
import { useEmailAccount } from "../hooks";
import { Field, field } from "../../../shared/ui/fields";

const PROVIDER_ORDER: EmailProvider[] = ["gmail", "outlook", "icloud", "yandex", "zoho", "custom"];
const labelOf = (p: EmailProvider) => (p === "custom" ? "Other server" : EMAIL_PROVIDERS[p].label);

/** The provider an address most likely belongs to; a domain of your own is a custom server. */
export function guessProvider(address: string): EmailProvider {
  const domain = address.split("@")[1]?.toLowerCase() ?? "";
  if (/^(gmail|googlemail)\.com$/.test(domain)) return "gmail";
  if (/^(outlook|hotmail|live|msn)\.[a-z.]+$/.test(domain)) return "outlook";
  if (/^(icloud|me|mac)\.com$/.test(domain)) return "icloud";
  if (/^(yandex\.[a-z.]+|ya\.ru)$/.test(domain)) return "yandex";
  if (/^zoho(mail)?\.[a-z.]+$/.test(domain)) return "zoho";
  return "custom";
}

/**
 * Add a sending account. Gmail, Outlook, iCloud and Yandex only take an app password over SMTP
 * (they refuse the normal one); Zoho and your own server take the normal password. The password
 * goes to the computer once, is checked by signing in, and is never shown again.
 */
export function ConnectEmailForm({ onDone, onCancel }: { onDone?: () => void; onCancel?: () => void }) {
  const { connect } = useEmailAccount();
  const [address, setAddress] = useState("");
  const [provider, setProvider] = useState<EmailProvider>("gmail");
  const [picked, setPicked] = useState(false);
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [host, setHost] = useState("");
  const [port, setPort] = useState("465");
  const [security, setSecurity] = useState<SmtpSecurity>("tls");
  const [username, setUsername] = useState("");

  const preset = provider === "custom" ? null : EMAIL_PROVIDERS[provider];
  const appPassword = preset?.password === "app";
  const addressOk = EmailAddressSchema.safeParse(address).success;
  const portNum = Number(port);
  const serverOk = provider !== "custom" || (/^[A-Za-z0-9.-]{3,}$/.test(host.trim()) && portNum >= 1 && portNum <= 65535);
  const passwordOk = provider === "gmail" ? password.replace(/\s+/g, "").length >= 16 : password.length > 0;
  const ready = addressOk && serverOk && passwordOk;
  // Say why the button is off: a bad address once you leave the field, a short Gmail app password as you type.
  const [addressLeft, setAddressLeft] = useState(false);
  const addressError = addressLeft && address.trim() && !addressOk ? "That isn't an email address" : null;
  const passwordError = provider === "gmail" && password.length > 0 && !passwordOk ? "Gmail app passwords are 16 letters" : null;

  const onAddress = (v: string) => {
    setAddress(v);
    if (picked) return;
    const guess = guessProvider(v);
    setProvider(guess);
    const domain = v.split("@")[1];
    if (guess === "custom" && domain && !host) setHost(`mail.${domain}`);
  };
  const choose = (p: EmailProvider) => {
    setPicked(true);
    setProvider(p);
    connect.reset();
    const domain = address.split("@")[1];
    if (p === "custom" && domain && !host) setHost(`mail.${domain}`);
  };
  const onPort = (v: string) => {
    setPort(v.replace(/\D/g, "").slice(0, 5));
    // The usual pairing; the switch below still overrides it.
    if (v === "465") setSecurity("tls");
    if (v === "587" || v === "25") setSecurity("starttls");
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    connect.mutate(
      {
        address: address.trim(),
        password,
        provider,
        ...(name.trim() ? { fromName: name.trim() } : {}),
        ...(provider === "custom" ? { host: host.trim(), port: portNum, security } : {}),
        ...(username.trim() ? { username: username.trim() } : {}),
      },
      { onSuccess: () => (setPassword(""), onDone?.()) },
    );
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Field label="Email address" error={addressError}>
        <input className={field} type="email" autoComplete="email" value={address} onChange={(e) => onAddress(e.target.value)} onBlur={() => setAddressLeft(true)} aria-invalid={addressError ? true : undefined} placeholder="you@example.com" autoFocus />
      </Field>

      <div role="radiogroup" aria-label="Email provider" className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-muted">Provider</span>
        <div className="grid grid-cols-3 gap-1.5">
          {PROVIDER_ORDER.map((p) => {
            const on = p === provider;
            return (
              <button
                key={p}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => choose(p)}
                className={cx("pressable min-h-9 truncate rounded-md px-2 text-xs font-medium ring-1 transition-colors", on ? "bg-fg text-bg ring-fg" : "bg-surface-2 text-muted ring-line hover:text-fg")}
              >
                {labelOf(p)}
              </button>
            );
          })}
        </div>
      </div>

      <p className="rounded-md bg-surface-2 px-3 py-2.5 text-xs leading-relaxed text-muted ring-1 ring-line">
        {appPassword ? (
          <>
            {preset!.label} refuses your normal password for sending from apps; it needs an <span className="text-fg">app password</span>
            {provider === "gmail" ? " (turn on 2-Step Verification first)" : ""}.{" "}
            {preset!.passwordUrl ? (
              <a href={preset!.passwordUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 font-medium text-fg underline-offset-2 hover:underline">
                Create one
                <ExternalLink className="size-3" strokeWidth={2} aria-hidden="true" />
              </a>
            ) : null}
            , name it “Jarvis” and paste it below.
          </>
        ) : provider === "zoho" ? (
          <>Your normal Zoho password works. With two-factor sign-in on, use an app-specific password instead.</>
        ) : (
          <>Your mailbox&apos;s normal password works. Your host lists the SMTP server in its mail settings, often mail.yourdomain.com on port 465 or 587.</>
        )}
      </p>

      {provider === "custom" ? (
        <div className="grid grid-cols-[1fr_6rem] gap-2">
          <Field label="SMTP server">
            <input className={cx(field, "font-mono")} value={host} onChange={(e) => setHost(e.target.value)} placeholder="mail.example.com" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
          </Field>
          <Field label="Port">
            <input className={cx(field, "font-mono")} inputMode="numeric" value={port} onChange={(e) => onPort(e.target.value)} placeholder="465" />
          </Field>
          <div className="col-span-2 flex items-center gap-1.5" role="radiogroup" aria-label="Encryption">
            {(["tls", "starttls"] as const).map((s) => (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={security === s}
                onClick={() => setSecurity(s)}
                className={cx("pressable rounded-full px-3 py-1 text-xs ring-1 transition-colors", security === s ? "bg-fg text-bg ring-fg" : "text-muted ring-line hover:text-fg")}
              >
                {s === "tls" ? "SSL/TLS" : "STARTTLS"}
              </button>
            ))}
            <span className="text-xs text-subtle">Always encrypted.</span>
          </div>
        </div>
      ) : null}

      <Field label={appPassword ? "App password" : "Password"} error={passwordError} hint="Kept only on this computer, readable by your user alone. Never shown again.">
        <input
          className={cx(field, appPassword && "font-mono tracking-wider")}
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-invalid={passwordError ? true : undefined}
          placeholder={appPassword ? "abcd efgh ijkl mnop" : "Your mailbox password"}
          spellCheck={false}
        />
      </Field>
      {provider === "custom" ? (
        <Field label="Sign-in name (optional)" hint="Only if your host uses a login other than the address.">
          <input className={field} value={username} onChange={(e) => setUsername(e.target.value)} placeholder={address || "you@example.com"} autoCapitalize="none" autoCorrect="off" spellCheck={false} />
        </Field>
      ) : null}
      <Field label="Name on your emails (optional)">
        <input className={field} value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" maxLength={80} />
      </Field>
      {connect.isError ? (
        <p role="alert" className="rounded-md bg-danger/10 px-3 py-2.5 text-sm ring-1 ring-danger/30">
          {connect.error.message}
        </p>
      ) : null}
      <div className={cx("grid gap-2", onCancel ? "grid-cols-2" : "grid-cols-1")}>
        {onCancel ? (
          <Button type="button" onClick={onCancel}>
            Cancel
          </Button>
        ) : null}
        <Button type="submit" variant="primary" disabled={!ready} loading={connect.isPending}>
          {connect.isPending ? "Signing in…" : `Add ${labelOf(provider) === "Other server" ? "account" : labelOf(provider)}`}
        </Button>
      </div>
    </form>
  );
}
