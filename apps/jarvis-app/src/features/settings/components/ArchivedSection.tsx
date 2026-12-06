import { ArchiveRestore, Trash2 } from "lucide-react";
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
      <p className="text-sm text-muted">Archived chats leave the sidebar. What Jarvis learned from them stays in Memory.</p>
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
              <span className="shrink-0 font-mono text-[11px] text-subtle tabular-nums">{shortAgo(t.archivedAt ?? t.updatedAt, now)}</span>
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
