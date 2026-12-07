import { useEffect, useState } from "react";
import { CheckCircle2, KeyRound, XCircle } from "lucide-react";
import type { DbConnection, DbEngine, DbSslMode, DbTestResult, SaveDbConnectionRequest } from "@superskill/protocol";
import { Button } from "../../../shared/ui/Button";
import { Field, field } from "../../../shared/ui/fields";
import { Segmented } from "../../../shared/ui/Segmented";
import { SelectPill } from "../../../shared/ui/SelectPill";
import { Sheet } from "../../../shared/ui/Sheet";
import { Switch } from "../../../shared/ui/Switch";
import { DEFAULT_PORT, ENGINE_LABEL } from "../format";
import { useDbConnectionMutations, useTestDraft, useVaultSecrets } from "../hooks";

type Mode = "fields" | "url" | "vault";

interface Draft {
  name: string;
  engine: DbEngine;
  mode: Mode;
  host: string;
  port: string;
  user: string;
  database: string;
  file: string;
  url: string;
  password: string;
  secretId: string;
  ssl: DbSslMode;
  allowWrites: boolean;
}

const fresh = (c: DbConnection | null): Draft => ({
  name: c?.name ?? "",
  engine: c?.engine ?? "postgres",
  mode: c?.urlRedacted ? "url" : "fields",
  host: c?.host ?? "",
  port: c?.port ? String(c.port) : "",
  user: c?.user ?? "",
  database: c?.database ?? "",
  file: c?.file ?? "",
  url: "",
  password: "",
  secretId: "",
  ssl: c?.ssl ?? "off",
  allowWrites: c?.allowWrites ?? false,
});

/** The request for a draft: only what the chosen way of connecting uses. */
export function draftRequest(d: Draft, editing: boolean): SaveDbConnectionRequest {
  const base = { name: d.name.trim(), engine: d.engine, allowWrites: d.allowWrites };
  if (d.engine === "sqlite") return { ...base, file: d.file.trim() };
  const common = { ...base, ssl: d.ssl, ...(d.database.trim() ? { database: d.database.trim() } : {}) };
  if (d.mode === "url") return { ...common, ...(d.url.trim() || !editing ? { url: d.url.trim() } : {}) };
  const fields = { ...common, host: d.host.trim(), ...(d.port ? { port: Number(d.port) } : {}), ...(d.user.trim() ? { user: d.user.trim() } : {}) };
  if (d.mode === "vault") return { ...fields, ...(d.secretId ? { secretId: d.secretId } : {}) };
  return { ...fields, ...(d.password ? { password: d.password } : {}) };
}

/** Add or change a connection; passwords and connection strings go into the vault. */
export function ConnectionSheet({ open, onClose, editing, onSaved }: { open: boolean; onClose: () => void; editing: DbConnection | null; onSaved: (c: DbConnection) => void }) {
  const [d, setD] = useState<Draft>(() => fresh(editing));
  const [result, setResult] = useState<DbTestResult | null>(null);
  const { create, update } = useDbConnectionMutations();
  const test = useTestDraft();
  const secrets = useVaultSecrets();
  useEffect(() => {
    if (open) {
      setD(fresh(editing));
      setResult(null);
    }
  }, [open, editing]);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => {
    setD((p) => ({ ...p, [k]: v }));
    setResult(null);
  };
  const sqlite = d.engine === "sqlite";
  const missing = !d.name.trim() ? "Give it a name" : sqlite ? (!d.file.trim() ? "Give the file's path" : null) : d.mode === "url" ? (!d.url.trim() && !editing?.urlRedacted ? "Paste a connection string" : null) : !d.host.trim() ? "Give a host" : null;
  const busy = create.isPending || update.isPending;
  const req = draftRequest(d, !!editing);

  const save = () => {
    if (missing) return;
    if (editing) {
      update.mutate({ id: editing.id, patch: req }, { onSuccess: (c) => (onSaved(c), onClose()) });
    } else create.mutate(req, { onSuccess: (c) => (onSaved(c), onClose()) });
  };

  const vaultOptions = (secrets.data ?? []).map((s) => ({ value: s.id, label: `${s.name} (${s.kind})` }));

  return (
    <Sheet open={open} onClose={onClose} title={editing ? `Edit ${editing.name}` : "New connection"} description="Passwords and connection strings are encrypted in the vault and never shown again." wide>
      <form
        className="flex flex-col gap-4 px-5 pt-2 pb-5"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <Field label="Name">
          <input className={field} value={d.name} onChange={(e) => set("name", e.target.value)} placeholder="Production" autoComplete="off" maxLength={80} />
        </Field>
        <Segmented label="Engine" value={d.engine} onChange={(v) => set("engine", v)} options={(["postgres", "mysql", "mongodb", "sqlite"] as const).map((e) => ({ value: e, label: ENGINE_LABEL[e] }))} />
        {sqlite ? (
          <Field label="File on the hub" hint="The full path of a .db / .sqlite file on the computer Jarvis runs on.">
            <input className={`${field} font-mono`} value={d.file} onChange={(e) => set("file", e.target.value)} placeholder="/srv/app/data.db" autoComplete="off" spellCheck={false} />
          </Field>
        ) : (
          <>
            <Segmented
              label="How to connect"
              value={d.mode}
              onChange={(v) => set("mode", v)}
              options={[
                { value: "fields", label: "Host" },
                { value: "url", label: "Connection string" },
                { value: "vault", label: "From vault" },
              ]}
            />
            {d.mode === "url" ? (
              <Field label="Connection string" hint={editing?.urlRedacted ? `Saved: ${editing.urlRedacted}. Paste a new one to replace it.` : d.engine === "mongodb" ? "mongodb:// or mongodb+srv://" : `${d.engine}://user:password@host:port/database`}>
                <input className={`${field} font-mono`} type="password" value={d.url} onChange={(e) => set("url", e.target.value)} autoComplete="off" spellCheck={false} placeholder={editing?.urlRedacted ? "•••••••• (unchanged)" : ""} />
              </Field>
            ) : (
              <>
                <div className="grid grid-cols-[minmax(0,1fr)_6.5rem] gap-3">
                  <Field label="Host">
                    <input className={field} value={d.host} onChange={(e) => set("host", e.target.value)} placeholder="db.example.com" autoComplete="off" spellCheck={false} />
                  </Field>
                  <Field label="Port">
                    <input className={`${field} tabular-nums`} inputMode="numeric" value={d.port} onChange={(e) => set("port", e.target.value.replace(/\D/g, "").slice(0, 5))} placeholder={String(DEFAULT_PORT[d.engine as Exclude<DbEngine, "sqlite">])} />
                  </Field>
                </div>
                <Field label="User">
                  <input className={field} value={d.user} onChange={(e) => set("user", e.target.value)} autoComplete="off" spellCheck={false} />
                </Field>
                {d.mode === "fields" ? (
                  <Field label="Password" hint={editing?.secretId ? "Saved in the vault. Type a new one to replace it." : undefined}>
                    <input className={field} type="password" value={d.password} onChange={(e) => set("password", e.target.value)} autoComplete="new-password" placeholder={editing?.secretId ? "•••••••• (unchanged)" : ""} />
                  </Field>
                ) : (
                  <Field label="Vault secret" hint={vaultOptions.length ? "A password or connection string saved in Settings › Passwords." : "Nothing in the vault yet: add one in Settings › Passwords."}>
                    <SelectPill label="Vault secret" value={d.secretId} onChange={(v) => set("secretId", v)} icon={<KeyRound className="size-4" aria-hidden="true" />} options={[{ value: "", label: "Choose…" }, ...vaultOptions]} />
                  </Field>
                )}
              </>
            )}
            <Field label="Database" hint={d.engine === "postgres" ? "Leave empty for the user's default." : undefined}>
              <input className={field} value={d.database} onChange={(e) => set("database", e.target.value)} autoComplete="off" spellCheck={false} />
            </Field>
            <Segmented
              label="Encryption"
              value={d.ssl}
              onChange={(v) => set("ssl", v)}
              options={[
                { value: "off", label: "Off" },
                { value: "require", label: "TLS" },
                { value: "verify", label: "TLS, verified" },
              ]}
            />
          </>
        )}
        <Switch label="Allow writes" description="Off: only reads ever run. On: each write still asks you first." checked={d.allowWrites} onChange={(v) => set("allowWrites", v)} />
        {result ? (
          <p role="status" className={`flex items-start gap-2 rounded-md px-3 py-2 text-sm ${result.ok ? "bg-surface-2" : "bg-danger-soft text-danger-text"}`}>
            {result.ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-signal" aria-hidden="true" /> : <XCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />}
            <span className="min-w-0 break-words">{result.ok ? `Connected in ${result.latencyMs} ms${result.serverVersion ? ` · ${result.serverVersion.split(" on ")[0]}` : ""}` : result.error}</span>
          </p>
        ) : null}
        <div className="flex items-center justify-end gap-2 pt-1">
          <Button type="button" variant="secondary" disabled={!!missing || test.isPending || (!!editing && d.mode !== "vault" && !d.password && !d.url && !!editing.secretId && !sqlite)} loading={test.isPending} onClick={() => test.mutate(req, { onSuccess: setResult, onError: (e) => setResult({ ok: false, serverVersion: null, latencyMs: 0, error: e.message }) })} title={editing && !sqlite ? "Test uses what you type here; for a saved password use Test on the connection" : undefined}>
            Test
          </Button>
          <Button variant="primary" type="submit" disabled={!!missing || busy} loading={busy} title={missing ?? undefined}>
            {editing ? "Save" : "Add connection"}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
