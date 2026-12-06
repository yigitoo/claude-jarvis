import { Clock, FileText, Pencil, Send, Settings2, type LucideIcon } from "lucide-react";
import { Link } from "wouter";
import { cx } from "../../../shared/lib/cx";

export type MailFolder = "sent" | "scheduled" | "templates";

export interface FolderInfo {
  id: MailFolder;
  label: string;
  icon: LucideIcon;
  count: number;
}

export const folderIcons: Record<MailFolder, LucideIcon> = { sent: Send, scheduled: Clock, templates: FileText };

/** The left rail on wider screens: Compose, then the folders, then the sending accounts. */
export function MailRail({
  folders,
  folder,
  onFolder,
  onCompose,
  accounts,
}: {
  folders: FolderInfo[];
  folder: MailFolder;
  onFolder: (f: MailFolder) => void;
  onCompose: () => void;
  accounts: string[];
}) {
  return (
    <nav aria-label="Mail folders" className="hidden w-16 shrink-0 flex-col gap-4 overflow-y-auto px-2 pt-1 pb-4 @2xl:flex @6xl:w-56 @6xl:px-3">
      <button
        type="button"
        onClick={onCompose}
        title="Compose"
        className="pressable inline-flex size-12 items-center justify-center gap-3 self-center rounded-lg bg-surface text-sm font-medium text-fg shadow-card ring-1 ring-line hover:bg-surface-2 @6xl:w-auto @6xl:self-start @6xl:px-5"
      >
        <Pencil className="size-4.5" strokeWidth={1.75} aria-hidden="true" />
        <span className="sr-only @6xl:not-sr-only">Compose</span>
      </button>
      <ul className="flex flex-col">
        {folders.map((f) => {
          const on = f.id === folder;
          return (
            <li key={f.id}>
              <button
                type="button"
                aria-current={on ? "page" : undefined}
                onClick={() => onFolder(f.id)}
                title={f.label}
                className={cx(
                  "relative flex h-10 w-full items-center justify-center gap-3 rounded-full text-left text-sm transition-colors @6xl:h-9 @6xl:justify-start @6xl:rounded-l-md @6xl:pr-4 @6xl:pl-3",
                  on ? "bg-signal-soft font-semibold text-fg" : "text-muted hover:bg-surface-2 hover:text-fg",
                )}
              >
                <f.icon className={cx("size-4.5 shrink-0", on ? "text-signal-text" : "")} strokeWidth={1.75} aria-hidden="true" />
                <span className="sr-only flex-1 truncate @6xl:not-sr-only">{f.label}</span>
                {f.count ? (
                  <span className={cx("absolute top-0.5 right-1 rounded-full bg-surface-3 px-1 text-[10px] leading-4 tabular-nums @6xl:static @6xl:bg-transparent @6xl:px-0 @6xl:text-xs", on ? "text-fg" : "text-subtle")}>{f.count}</span>
                ) : null}
              </button>
            </li>
          );
        })}
      </ul>
      <div className="mt-auto flex flex-col gap-1 border-t border-line pt-3">
        <p className="micro-label hidden px-3 @6xl:block">Sending as</p>
        {accounts.map((a) => (
          <p key={a} className="hidden truncate px-3 text-xs text-muted @6xl:block" title={a}>
            {a}
          </p>
        ))}
        <Link href="/settings/email" title="Email accounts" className="mt-1 flex h-9 items-center justify-center gap-2 rounded-md text-xs text-muted hover:bg-surface-2 hover:text-fg @6xl:h-8 @6xl:justify-start @6xl:px-3">
          <Settings2 className="size-4 @6xl:size-3.5" strokeWidth={1.75} aria-hidden="true" />
          <span className="sr-only @6xl:not-sr-only">Accounts</span>
        </Link>
      </div>
    </nav>
  );
}

/** The same folders as a row of tabs, on phones where there is no room for the rail. */
export function MailTabs({ folders, folder, onFolder }: { folders: FolderInfo[]; folder: MailFolder; onFolder: (f: MailFolder) => void }) {
  return (
    <div role="tablist" aria-label="Mail folders" className="flex shrink-0 gap-1 overflow-x-auto px-2 pb-2 [scrollbar-width:none] @2xl:hidden">
      {folders.map((f) => {
        const on = f.id === folder;
        return (
          <button
            key={f.id}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onFolder(f.id)}
            className={cx(
              "pressable inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm ring-1 transition-colors",
              on ? "bg-signal-soft font-medium text-fg ring-transparent" : "text-muted ring-line hover:text-fg",
            )}
          >
            <f.icon className={cx("size-4", on ? "text-signal-text" : "")} strokeWidth={1.75} aria-hidden="true" />
            {f.label}
            {f.count ? <span className="text-xs tabular-nums text-subtle">{f.count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
