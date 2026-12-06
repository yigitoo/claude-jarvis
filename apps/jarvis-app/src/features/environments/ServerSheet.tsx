import { useState, type FormEvent, type ReactNode } from "react";
import { CircleAlert, CircleCheck, Server } from "lucide-react";
import { useMutation } from "@tanstack/react-query";
import { RemotePathSchema, SshHostSchema, type CheckServerResponse, type Workspace } from "@superskill/protocol";
import { api } from "../../shared/api";
import { cx } from "../../shared/lib/cx";
import { Button } from "../../shared/ui/Button";
import { Sheet } from "../../shared/ui/Sheet";
import { updateSettings } from "../settings/store";
import { locationHint } from "./environments";
import { useEnvironmentMutations, useSshHosts } from "./hooks";
import { field } from "../../shared/ui/fields";


const agentName: Record<string, string> = { "claude-code": "Claude Code", codex: "Codex", gemini: "Gemini", opencode: "opencode" };

function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-xs font-medium text-muted">{label}</span>
      {children}
      {hint ? <span className="text-xs text-subtle">{hint}</span> : null}
    </label>
  );
}

function CheckResult({ r }: { r: CheckServerResponse }) {
  const Icon = r.ok ? CircleCheck : CircleAlert;
  return (
    <p role="status" className={cx("flex items-start gap-2 rounded-md px-3 py-2.5 text-sm ring-1", r.ok ? "bg-signal/10 text-fg ring-signal/30" : "bg-danger/10 text-fg ring-danger/30")}>
      <Icon className={cx("mt-0.5 size-4 shrink-0", r.ok ? "text-signal-text" : "text-danger")} strokeWidth={2} aria-hidden="true" />
      <span>
        {r.detail}
        {r.agents.length ? <span className="text-muted"> Found {r.agents.map((a) => agentName[a] ?? a).join(", ")}.</span> : null}
        {r.ok && !r.agents.includes("claude-code") ? <span className="block pt-1 text-xs text-muted">Install Claude Code there (npm install -g @anthropic-ai/claude-code) and sign in once to get phone approvals.</span> : null}
      </span>
    </p>
  );
}

/**
 * Projects on your own servers. The agent runs there over SSH with the keys this computer already
 * uses; Claude Code's risky steps still come to your phone for approval.
 */
export function ServerSheet({ open, onClose, servers }: { open: boolean; onClose: () => void; servers: Workspace[] }) {
  const hosts = useSshHosts(open).data?.hosts ?? [];
  const { addServer } = useEnvironmentMutations();
  const [adding, setAdding] = useState(servers.length === 0);
  const [host, setHost] = useState("");
  const [path, setPath] = useState("");
  const [name, setName] = useState("");
  const check = useMutation({ mutationFn: () => api.checkServer({ host: host.trim(), path: path.trim() }) });
  const hostOk = SshHostSchema.safeParse(host.trim()).success;
  const pathOk = RemotePathSchema.safeParse(path.trim()).success;
  const ready = hostOk && pathOk;

  const close = () => {
    check.reset();
    setAdding(servers.length === 0);
    onClose();
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    addServer.mutate({ host: host.trim(), path: path.trim(), ...(name.trim() ? { name: name.trim() } : {}) }, { onSuccess: close });
  };
  const pick = (w: Workspace) => {
    updateSettings({ workspaceId: w.id });
    close();
  };

  return (
    <Sheet open={open} onClose={close} title="Your servers" description="Tasks run on the server over SSH, with the keys this computer already uses.">
      <div className="flex flex-col gap-4 px-4 pt-1 pb-5">
        {servers.length ? (
          <ul className="-mx-3 flex flex-col">
            {servers.map((w) => (
              <li key={w.id}>
                <button type="button" onClick={() => pick(w)} className="pressable flex min-h-14 w-full items-center gap-3 rounded-md px-3 py-2 text-left hover:bg-surface-2 pointer-fine:min-h-12">
                  <Server className="size-5 shrink-0 text-muted" strokeWidth={1.75} aria-hidden="true" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-medium">{w.name}</span>
                    <span className="truncate font-mono text-xs text-muted">{locationHint(w)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}

        {adding ? (
          <form onSubmit={submit} className="flex flex-col gap-4">
            {servers.length ? <span className="text-xs font-medium tracking-wide text-subtle uppercase">Add a server</span> : null}
            {hosts.length ? (
              <div role="radiogroup" aria-label="Servers in ~/.ssh/config" className="flex flex-col gap-2">
                <span className="text-sm text-muted">From your SSH config</span>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                  {hosts.map((h) => {
                    const on = host === h;
                    return (
                      <button
                        key={h}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        onClick={() => (setHost(h), check.reset())}
                        className={cx(
                          "pressable flex min-h-10 min-w-0 items-center gap-2 rounded-md px-3 text-left text-sm ring-1 transition-colors",
                          on ? "bg-fg text-bg ring-fg" : "bg-surface-2 text-fg ring-line hover:ring-line-strong",
                        )}
                      >
                        <Server className={cx("size-3.5 shrink-0", on ? "text-bg" : "text-muted")} strokeWidth={1.75} aria-hidden="true" />
                        <span className="truncate font-mono text-xs">{h}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}
            <Field label={hosts.length ? "Or another server" : "Server"} hint="user@address. The computer's SSH key must already work there.">
              <input
                className={cx(field, "font-mono")}
                value={host}
                onChange={(e) => (setHost(e.target.value), check.reset())}
                placeholder="deploy@203.0.113.10"
                autoCapitalize="none"
                autoCorrect="off"
                autoComplete="off"
                spellCheck={false}
                maxLength={200}
              />
            </Field>
            <Field label="Project folder on the server" hint={path && !pathOk ? "Start with / or ~/" : undefined}>
              <input className={cx(field, "font-mono")} value={path} onChange={(e) => (setPath(e.target.value), check.reset())} placeholder="~/apps/my-site" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={500} />
            </Field>
            <Field label="Name (optional)">
              <input className={field} value={name} onChange={(e) => setName(e.target.value)} placeholder={path.trim().split("/").filter(Boolean).pop() ?? "my-site"} maxLength={120} />
            </Field>
            {check.data ? <CheckResult r={check.data} /> : null}
            {check.isError ? <CheckResult r={{ ok: false, detail: check.error.message, agents: [], path: null }} /> : null}
            <div className="grid grid-cols-2 gap-2">
              <Button onClick={() => check.mutate()} disabled={!ready} loading={check.isPending}>
                Test connection
              </Button>
              <Button type="submit" variant="primary" disabled={!ready || check.data?.ok === false} loading={addServer.isPending}>
                Add server
              </Button>
            </div>
          </form>
        ) : (
          <Button onClick={() => setAdding(true)}>Add a server</Button>
        )}
      </div>
    </Sheet>
  );
}
