import { ArchiveRestore, Trash2 } from "lucide-react";
import { TRASH_DAYS } from "@superskill/protocol";
import { Link } from "wouter";
import { useNow } from "../../../shared/hooks/useNow";
import { shortAgo } from "../../../shared/lib/format";
import { Button } from "../../../shared/ui/Button";
import { deleteAfterConfirm } from "../../../shared/ui/confirmDelete";
import { Notice } from "../../../shared/ui/Notice";
import { Skeleton } from "../../../shared/ui/Skeleton";
import { useArchivedTasks, useManageTask } from "../../tasks/hooks/useManageTask";

/** Chats put away from the sidebar: open one, bring it back, or delete it for good. */
export function ArchivedSection() {
  const archived = useArchivedTasks(true);
  const { unarchive, remove } = useManageTask();
  const now = useNow(60_000);
  const items = archived.data?.items ?? [];
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">Archived chats leave the sidebar. What Jarvis learned from them stays in Memory. Deleted chats wait here for {TRASH_DAYS} days: restore them, or delete them now.</p>
      {archived.isError ? (
        <Notice tone="danger" title="Couldn't load archived chats" action={<Button size="sm" onClick={() => void archived.refetch()}>Try again</Button>}>
          {archived.error.message}
        </Notice>
      ) : null}
      {archived.isPending ? (
        <div className="flex flex-col gap-2">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-11 rounded-md" />
          ))}
        </div>
      ) : null}
      {archived.isSuccess && items.length === 0 ? <p className="py-6 text-center text-sm text-subtle">Nothing archived.</p> : null}
      {items.length ? (
        <ul className="divide-y divide-line rounded-lg bg-surface px-1 shadow-card">
          {items.map((t) => (
            <li key={t.id} className="flex min-h-12 items-center gap-2 py-1 pl-3">
              <Link href={`/t/${t.id}`} className="min-w-0 flex-1 truncate text-sm text-fg hover:underline">
                {t.title}
              </Link>
              {t.deleteAt ? (
                <span title={`Removed for good on ${new Date(t.deleteAt).toLocaleString()}`} className="shrink-0 rounded-sm bg-danger/10 px-1.5 py-0.5 text-[11px] font-medium text-danger-text tabular-nums">
                  Deletes in {untilLabel(t.deleteAt, now)}
                </span>
              ) : (
                <span className="shrink-0 font-mono text-[11px] text-subtle tabular-nums">{shortAgo(t.archivedAt ?? t.updatedAt, now)}</span>
              )}
              <button type="button" onClick={() => unarchive(t)} aria-label={`Restore ${t.title}`} title="Restore" className="pressable inline-flex size-11 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-fg pointer-fine:size-8">
                <ArchiveRestore className="size-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => deleteAfterConfirm({ title: `Delete "${t.title}"?`, description: "The chat and its line in Memory go for good." }, () => remove(t))}
                aria-label={`Delete ${t.title}`}
                title="Delete"
                className="pressable inline-flex size-11 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-danger-text pointer-fine:size-8"
              >
                <Trash2 className="size-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** "1d 4h", "5h", "12m": how long until a deleted chat goes for good. */
export function untilLabel(iso: string, now: number): string {
  const ms = Math.max(0, Date.parse(iso) - now);
  const h = Math.floor(ms / 3_600_000);
  if (h >= 24) return `${Math.floor(h / 24)}d ${h % 24}h`;
  if (h >= 1) return `${h}h`;
  return `${Math.max(1, Math.ceil(ms / 60_000))}m`;
}
