import { useState, type FormEvent } from "react";
import { Copy, Eye, EyeOff, Globe, KeyRound, Pencil, Plus, RefreshCw, ShieldCheck, Trash2 } from "lucide-react";
import type { VaultSecret, VaultSecretKind } from "@superskill/protocol";
import { api } from "../../../shared/api";
import { useNow } from "../../../shared/hooks/useNow";
import { cx } from "../../../shared/lib/cx";
import { toast } from "../../../shared/toast/toast";
import { Button } from "../../../shared/ui/Button";
import { ConfirmDialog } from "../../../shared/ui/ConfirmDialog";
import { deleteAfterConfirm } from "../../../shared/ui/confirmDelete";
import { Field, field } from "../../../shared/ui/fields";
import { IconButton } from "../../../shared/ui/IconButton";
import { Segmented } from "../../../shared/ui/Segmented";
import { Sheet } from "../../../shared/ui/Sheet";
import { Switch } from "../../../shared/ui/Switch";
import { useVaultMutations, useVaultSecrets, useVaultTotp } from "../../databases/hooks";
import { generatePassword, siteOf, strength } from "../../databases/password";
import { SettingsGroup } from "./SettingsGroup";

const KIND_LABEL: Record<VaultSecretKind, string> = { login: "Login", password: "Password", "connection-string": "Connection string", token: "Token", other: "Other" };
/** A revealed value stays on screen this long. */
const SHOW_MS = 30_000;

/** Logins, database passwords and tokens, encrypted on the hub; values come back only when you ask. */
export function VaultSection() {
  const secrets = useVaultSecrets();
  const { remove } = useVaultMutations();
  const [sheet, setSheet] = useState<{ editing: VaultSecret | null } | null>(null);
  const [asking, setAsking] = useState<VaultSecret | null>(null);
  const [shown, setShown] = useState<{ id: string; value: string; notes: string | null } | null>(null);
  const [q, setQ] = useState("");
  const list = secrets.data ?? [];
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const visible = list.filter((s) => words.every((w) => `${s.name} ${s.url ?? ""} ${s.username ?? ""}`.toLowerCase().includes(w)));

  const reveal = async (s: VaultSecret, why: "show" | "copy") => {
    setAsking(null);
    try {
      const r = await api.revealVaultSecret(s.id, why);
      if (why === "copy") {
        await navigator.clipboard.writeText(r.value);
        toast(`Copied the password for ${s.name}`, "success");
      } else {
        setShown({ id: s.id, ...r });
        window.setTimeout(() => setShown((cur) => (cur?.id === s.id ? null : cur)), SHOW_MS);
      }
    } catch (e) {
      toast(`Couldn't open ${s.name}: ${e instanceof Error ? e.message : String(e)}`, "danger");
    }
  };

  return (
    <SettingsGroup title="Passwords">
      <div className="flex flex-col gap-3 py-3.5">
        <div className="flex items-start gap-3">
          <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface-2 ring-1 ring-line">
            <ShieldCheck className="size-[18px]" strokeWidth={1.75} />
          </span>
          <p className="min-w-0 flex-1 text-sm text-muted">Encrypted on the hub with a key only it holds. Values never come back in lists; showing or copying one is written to the activity log.</p>
          <Button size="sm" onClick={() => setSheet({ editing: null })}>
            <Plus className="size-3.5" strokeWidth={2} aria-hidden="true" /> Add
          </Button>
        </div>
        {list.length > 6 ? <input type="search" className={field} placeholder="Search by name, site or username" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search passwords" /> : null}
      </div>
      {secrets.isPending ? (
        <p className="py-4 text-sm text-muted">Loading…</p>
      ) : secrets.isError ? (
        <p className="py-4 text-sm text-danger-text">Couldn't load the vault: {secrets.error.message}</p>
      ) : list.length === 0 ? (
        <p className="py-4 text-sm text-muted">Nothing saved yet. Add a login, or save a database password from Databases.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {visible.map((s) => (
            <SecretRow
              key={s.id}
              s={s}
              shown={shown?.id === s.id ? shown : null}
              onHide={() => setShown(null)}
              onReveal={() => setAsking(s)}
              onEdit={() => setSheet({ editing: s })}
              onDelete={() =>
                deleteAfterConfirm(
                  {
                    title: `Delete ${s.name}?`,
                    description: s.usedBy.length ? `${s.usedBy.map((u) => u.name).join(", ")} use${s.usedBy.length === 1 ? "s" : ""} it: point ${s.usedBy.length === 1 ? "that connection" : "those"} elsewhere first.` : "It's gone for good: the vault keeps no copy.",
                    confirmLabel: "Delete",
                  },
                  () => remove.mutate(s.id),
                )
              }
            />
          ))}
          {visible.length === 0 ? <li className="py-4 text-sm text-muted">Nothing matches "{q}".</li> : null}
        </ul>
      )}
      <ConfirmDialog
        open={!!asking}
        onClose={() => setAsking(null)}
        icon={Eye}
        title={asking ? `Open the password for ${asking.name}?` : ""}
        description="It's decrypted on the hub and sent to this device only. Showing it keeps it on screen for 30 seconds."
        actions={
          <>
            <Button variant="secondary" onClick={() => setAsking(null)}>
              Cancel
            </Button>
            <Button variant="secondary" onClick={() => asking && void reveal(asking, "copy")}>
              Copy
            </Button>
            <Button variant="primary" onClick={() => asking && void reveal(asking, "show")}>Show</Button>
          </>
        }
      />
      {sheet ? <SecretSheet editing={sheet.editing} onClose={() => setSheet(null)} /> : null}
    </SettingsGroup>
  );
}

function SecretRow({ s, shown, onHide, onReveal, onEdit, onDelete }: { s: VaultSecret; shown: { value: string; notes: string | null } | null; onHide: () => void; onReveal: () => void; onEdit: () => void; onDelete: () => void }) {
  const [code, setCode] = useState(false);
  const site = siteOf(s.url);
  const sub = [site ?? (s.kind === "login" ? null : KIND_LABEL[s.kind]), s.username, s.usedBy.length ? `used by ${s.usedBy.map((u) => u.name).join(", ")}` : null].filter(Boolean).join(" · ");
  const copyUser = () => void navigator.clipboard.writeText(s.username ?? "").then(() => toast("Username copied", "success"));
  return (
    <li className="flex flex-col gap-2 py-2.5">
      <div className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1">
        {s.kind === "login" ? <Globe className="size-4.5 shrink-0 text-muted" strokeWidth={1.75} aria-hidden="true" /> : <KeyRound className="size-4.5 shrink-0 text-muted" strokeWidth={1.75} aria-hidden="true" />}
        <span className="flex min-w-40 flex-1 flex-col">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-sm">{s.name}</span>
            {s.autoFill ? <span className="micro-label shrink-0 rounded bg-surface-2 px-1.5 py-0.5">auto</span> : null}
          </span>
          <span className="truncate text-xs text-subtle">{sub || `${s.length} characters`}</span>
        </span>
        <span className="ml-auto flex shrink-0 items-center">
          {s.hasTotp ? (
            <Button size="sm" variant="ghost" onClick={() => setCode((v) => !v)} aria-pressed={code}>
              {code ? "Hide code" : "Code"}
            </Button>
          ) : null}
          {s.username ? (
            <IconButton label={`Copy username for ${s.name}`} onClick={copyUser} className="max-sm:hidden">
              <Copy className="size-4" strokeWidth={1.75} aria-hidden="true" />
            </IconButton>
          ) : null}
          <IconButton label={shown ? `Hide the password for ${s.name}` : `Show or copy the password for ${s.name}`} onClick={shown ? onHide : onReveal}>
            {shown ? <EyeOff className="size-4" strokeWidth={1.75} aria-hidden="true" /> : <Eye className="size-4" strokeWidth={1.75} aria-hidden="true" />}
          </IconButton>
          <IconButton label={`Edit ${s.name}`} onClick={onEdit}>
            <Pencil className="size-4" strokeWidth={1.75} aria-hidden="true" />
          </IconButton>
          <IconButton label={`Delete ${s.name}`} onClick={onDelete}>
            <Trash2 className="size-4" strokeWidth={1.75} aria-hidden="true" />
          </IconButton>
        </span>
      </div>
      {code ? <TotpCode id={s.id} /> : null}
      {shown ? (
        <div className="ml-7.5 flex flex-col gap-1.5 rounded-md bg-surface-2 px-3 py-2">
          <code className="font-mono text-sm break-all select-all">{shown.value}</code>
          {shown.notes ? <p className="text-xs whitespace-pre-wrap text-muted">{shown.notes}</p> : null}
        </div>
      ) : null}
    </li>
  );
}

function TotpCode({ id }: { id: string }) {
  const totp = useVaultTotp(id);
  const now = useNow(1000);
  if (totp.isError) return <p className="ml-7.5 text-xs text-danger-text">Couldn't make a code: {totp.error.message}</p>;
  const d = totp.data;
  return (
    <div className="ml-7.5 flex items-center gap-3">
      <button
        type="button"
        disabled={!d}
        onClick={() => d && void navigator.clipboard.writeText(d.code).then(() => toast("Code copied", "success"))}
        className="pressable rounded-md bg-surface-2 px-3 py-1.5 font-mono text-lg tracking-[0.2em] tabular-nums hover:bg-surface-3"
        aria-label={d ? `Code ${d.code}, copy` : "Loading code"}
      >
        {d ? `${d.code.slice(0, 3)} ${d.code.slice(3)}` : "··· ···"}
      </button>
      {d ? <span className="text-xs text-subtle tabular-nums">{Math.max(0, d.expiresIn - Math.floor((now - totp.dataUpdatedAt) / 1000))}s left</span> : null}
    </div>
  );
}

interface Draft {
  name: string;
  kind: VaultSecretKind;
  url: string;
  username: string;
  value: string;
  totp: string;
  notes: string;
  autoFill: boolean;
}

function SecretSheet({ editing, onClose }: { editing: VaultSecret | null; onClose: () => void }) {
  const { create, update } = useVaultMutations();
  const [d, setD] = useState<Draft>(() => ({
    name: editing?.name ?? "",
    kind: editing?.kind ?? "login",
    url: editing?.url ?? "",
    username: editing?.username ?? "",
    value: "",
    totp: "",
    notes: "",
    autoFill: editing?.autoFill ?? false,
  }));
  const [show, setShow] = useState(false);
  const [dropTotp, setDropTotp] = useState(false);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));
  const login = d.kind === "login";
  const name = d.name.trim() || (login ? (siteOf(d.url) ?? "") : "");
  const missing = !name ? "Give it a name" : !editing && !d.value ? "Enter the password" : null;
  const busy = create.isPending || update.isPending;
  const meter = d.value ? strength(d.value) : null;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (missing) return;
    const loginFields = login ? { url: d.url.trim(), username: d.username.trim(), autoFill: d.autoFill } : {};
    const totp = d.totp.trim() ? { totp: d.totp.trim() } : dropTotp ? { totp: "" } : {};
    const notes = d.notes ? { notes: d.notes } : {};
    if (editing)
      update.mutate({ id: editing.id, patch: { name, kind: d.kind, ...(d.value ? { value: d.value } : {}), ...loginFields, ...totp, ...notes } }, { onSuccess: onClose });
    else create.mutate({ name, kind: d.kind, value: d.value, ...loginFields, ...totp, ...notes }, { onSuccess: onClose });
  };

  const kinds: { value: VaultSecretKind; label: string }[] = [
    { value: "login", label: "Login" },
    { value: "password", label: "Password" },
    { value: "token", label: "Token" },
    { value: "other", label: "Other" },
    ...(d.kind === "connection-string" ? [{ value: "connection-string" as const, label: "URL" }] : []),
  ];

  return (
    <Sheet open onClose={onClose} title={editing ? `Edit ${editing.name}` : "New password"} description={editing ? "Leave a secret field empty to keep what's saved." : "Encrypted on the hub as soon as you save."}>
      <form onSubmit={submit} className="flex flex-col gap-4 px-5 pt-2 pb-5">
        <Segmented label="Kind" value={d.kind} onChange={(v) => set("kind", v)} options={kinds} />
        {login ? (
          <Field label="Website" hint="The address you sign in at.">
            <input className={field} value={d.url} onChange={(e) => set("url", e.target.value)} placeholder="github.com" inputMode="url" autoComplete="off" spellCheck={false} />
          </Field>
        ) : null}
        <Field label="Name">
          <input className={field} value={d.name} onChange={(e) => set("name", e.target.value)} placeholder={login ? (siteOf(d.url) ?? "GitHub") : "Prod database"} autoComplete="off" />
        </Field>
        {login ? (
          <Field label="Username or email">
            <input className={field} value={d.username} onChange={(e) => set("username", e.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} />
          </Field>
        ) : null}
        <Field
          label={d.kind === "token" ? "Token" : "Password"}
          hint={
            meter ? (
              <span className="flex items-center gap-2">
                <span aria-hidden="true" className="flex h-1 w-24 gap-0.5">
                  {[0, 1, 2].map((i) => (
                    <span key={i} className={cx("flex-1 rounded-full", i <= ["weak", "fair", "strong"].indexOf(meter) ? (meter === "weak" ? "bg-danger" : meter === "fair" ? "bg-[oklch(0.75_0.13_80)]" : "bg-signal") : "bg-line")} />
                  ))}
                </span>
                <span className="capitalize">{meter}</span>
              </span>
            ) : editing ? (
              `Saved: ${editing.length} characters.`
            ) : undefined
          }
        >
          <span className="flex gap-2">
            <input className={cx(field, "min-w-0 flex-1 font-mono")} type={show ? "text" : "password"} value={d.value} onChange={(e) => set("value", e.target.value)} autoComplete="new-password" spellCheck={false} placeholder={editing ? "Unchanged" : undefined} />
            <IconButton label={show ? "Hide" : "Show"} onClick={() => setShow((v) => !v)}>
              {show ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
            </IconButton>
            {d.kind === "token" ? null : (
              <IconButton
                label="Generate a strong password"
                onClick={() => {
                  set("value", generatePassword());
                  setShow(true);
                }}
              >
                <RefreshCw className="size-4" aria-hidden="true" />
              </IconButton>
            )}
          </span>
        </Field>
        {login ? (
          <>
            <Field label="Authenticator key" hint={editing?.hasTotp && !dropTotp ? "One is saved; paste a new key to replace it." : "The setup key or otpauth:// link from the site's 2FA page. Optional."}>
              <span className="flex gap-2">
                <input className={cx(field, "min-w-0 flex-1 font-mono")} value={d.totp} onChange={(e) => set("totp", e.target.value)} autoComplete="off" spellCheck={false} placeholder={editing?.hasTotp && !dropTotp ? "Unchanged" : "JBSW Y3DP EHPK 3PXP"} />
                {editing?.hasTotp && !dropTotp ? (
                  <Button type="button" size="sm" variant="ghost" onClick={() => setDropTotp(true)}>
                    Remove
                  </Button>
                ) : null}
              </span>
            </Field>
            <Switch label="Let Jarvis use it without asking" description="For a matching site. Jarvis can't sign in to sites for you yet; this is saved for when it can." checked={d.autoFill} onChange={(v) => set("autoFill", v)} />
          </>
        ) : null}
        <Field label="Notes" hint={editing?.hasNotes ? "Saved notes stay unless you type new ones." : "Recovery codes, security answers. Encrypted too."}>
          <textarea className={cx(field, "min-h-20 resize-y")} value={d.notes} onChange={(e) => set("notes", e.target.value)} placeholder={editing?.hasNotes ? "Unchanged" : undefined} />
        </Field>
        <div className="flex items-center justify-end gap-2 pt-1">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" disabled={!!missing || busy} loading={busy} title={missing ?? undefined}>
            {editing ? "Save" : "Add"}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
