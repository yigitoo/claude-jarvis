import { useState } from "react";
import { Link } from "wouter";
import { ChevronRight, Mail, Plus, Trash2 } from "lucide-react";
import { EMAIL_PROVIDERS, type EmailAccount } from "@superskill/protocol";
import { Button } from "../../../shared/ui/Button";
import { ConnectEmailForm } from "../../email/components/ConnectEmailForm";
import { useEmailAccount, useEmailStatus } from "../../email/hooks";
import { SettingsGroup } from "./SettingsGroup";
import { deleteAfterConfirm } from "../../../shared/ui/confirmDelete";

const providerLabel = (a: EmailAccount) => (a.provider === "custom" ? a.host : EMAIL_PROVIDERS[a.provider].label);

function AccountRow({ a }: { a: EmailAccount }) {
  const { remove, makeDefault } = useEmailAccount();
  const busy = (remove.isPending && remove.variables?.id === a.id) || (makeDefault.isPending && makeDefault.variables?.id === a.id);
  return (
    <li className="flex min-h-14 items-center gap-3 py-2.5">
      <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-fg ring-1 ring-line">
        <Mail className="size-[18px]" strokeWidth={1.75} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate text-sm font-medium">{a.address}</span>
          {a.isDefault ? <span className="shrink-0 rounded-full bg-surface-2 px-2 py-0.5 text-[11px] text-muted ring-1 ring-line">Default</span> : null}
        </span>
        <span className="truncate text-xs text-muted">
          {providerLabel(a)}
          {a.fromName ? ` · sends as “${a.fromName}”` : ""}
        </span>
      </span>
      {a.isDefault ? null : (
        <Button size="sm" variant="ghost" onClick={() => makeDefault.mutate(a)} disabled={busy}>
          Make default
        </Button>
      )}
      <button
        type="button"
        onClick={() => deleteAfterConfirm({ title: `Remove ${a.address}?`, description: "Jarvis forgets this account and deletes its saved password.", confirmLabel: "Remove" }, () => remove.mutate(a))}
        disabled={busy}
        aria-label={`Remove ${a.address}`}
        className="pressable inline-flex size-11 shrink-0 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-danger disabled:opacity-50 pointer-fine:size-8"
      >
        <Trash2 className="size-4" strokeWidth={1.75} aria-hidden="true" />
      </button>
    </li>
  );
}

/** The accounts Jarvis sends from. Tasks can send only after you approve each email. */
export function EmailSection() {
  const query = useEmailStatus();
  const status = query.data;
  const [adding, setAdding] = useState(false);
  if (query.isError)
    return (
      <SettingsGroup title="Email">
        <p className="py-3 text-sm text-danger-text">Couldn't load email accounts. {query.error.message}</p>
      </SettingsGroup>
    );
  if (!status) return null;
  const accounts = status.accounts;

  return (
    <SettingsGroup title="Email">
      {accounts.length ? (
        <>
          <p className="py-3 text-xs leading-relaxed text-muted">Mail goes out from the default account unless you pick another. Every email a task writes asks you first.</p>
          <ul className="flex flex-col">
            {accounts.map((a) => (
              <AccountRow key={a.id} a={a} />
            ))}
          </ul>
        </>
      ) : null}
      {adding || !accounts.length ? (
        <div className="py-4">
          <ConnectEmailForm onDone={() => setAdding(false)} onCancel={accounts.length ? () => setAdding(false) : undefined} />
        </div>
      ) : (
        <div className="py-3">
          <Button size="sm" onClick={() => setAdding(true)}>
            <Plus className="size-3.5" strokeWidth={2} aria-hidden="true" />
            Add account
          </Button>
        </div>
      )}
      {accounts.length ? (
        <Link href="/email" className="flex min-h-12 items-center justify-between py-2 text-sm text-muted hover:text-fg">
          Outbox, scheduled mail and templates
          <ChevronRight className="size-4" aria-hidden="true" />
        </Link>
      ) : null}
    </SettingsGroup>
  );
}
