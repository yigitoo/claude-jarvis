import { useState } from "react";
import { AtSign, Check, ChevronDown, Inbox, Settings2 } from "lucide-react";
import { useLocation } from "wouter";
import type { EmailAccount, OutboxItem } from "@superskill/protocol";
import { readJson, writeJson } from "../../../shared/lib/storage";
import { Menu, type MenuItem } from "../../../shared/ui/Menu";

const KEY = "jarvis.email.account";
export const ALL = "all";

/** The account the Email screen shows (an address, or ALL), remembered on this device. */
export function useMailAccount(accounts: EmailAccount[]): [string, (a: string) => void] {
  const [picked, setPicked] = useState<string>(() => readJson<string>(KEY, ALL));
  const set = (a: string) => {
    setPicked(a);
    writeJson(KEY, a);
  };
  // An account removed since (or one this device never had) falls back to all of them.
  const current = picked !== ALL && accounts.some((a) => a.address === picked) ? picked : ALL;
  return [current, set];
}

/** Which account sent a mail: its own `from`, or the default account for mail queued before accounts. */
export const sentFrom = (m: Pick<OutboxItem, "from">, accounts: EmailAccount[]): string | null =>
  m.from ?? accounts.find((a) => a.isDefault)?.address ?? accounts[0]?.address ?? null;

/**
 * The address under the Email heading, as a switcher (as in Gmail): all accounts, or one of them.
 * With a single account it is plain text.
 */
export function AccountSwitcher({ accounts, value, onChange }: { accounts: EmailAccount[]; value: string; onChange: (a: string) => void }) {
  const [, navigate] = useLocation();
  if (accounts.length < 2) return <>{accounts[0]?.address ?? null}</>;
  const items: MenuItem[] = [
    { label: "All accounts", icon: value === ALL ? Check : Inbox, hint: `${accounts.length} accounts`, onSelect: () => onChange(ALL) },
    ...accounts.map((a, i) => ({
      label: a.address,
      icon: value === a.address ? Check : AtSign,
      hint: a.isDefault ? "Default for sending" : a.fromName ?? undefined,
      separated: i === 0,
      onSelect: () => onChange(a.address),
    })),
    { label: "Manage accounts", icon: Settings2, separated: true, onSelect: () => navigate("/settings/email") },
  ];
  const shown = value === ALL ? "All accounts" : value;
  return (
    <Menu
      label={`Account: ${shown}. Switch account`}
      placement="down"
      items={items}
      trigger={
        <>
          <span className="truncate">{shown}</span>
          <ChevronDown className="size-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
        </>
      }
      triggerClassName="pressable -mx-1.5 inline-flex max-w-[min(20rem,70vw)] items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-muted hover:bg-surface-2 hover:text-fg aria-expanded:bg-surface-2 aria-expanded:text-fg pointer-coarse:min-h-8"
    />
  );
}
