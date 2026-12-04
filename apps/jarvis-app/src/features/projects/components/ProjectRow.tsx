import { FolderClosed } from "lucide-react";
import type { Workspace } from "@superskill/protocol";
import { cx } from "../../../shared/lib/cx";
import { shortAgo } from "../../../shared/lib/format";

/** A workspace as a plain row: folder, name, path, last activity. The current one is lit. */
export function ProjectRow({ workspace, current, lastAt, now, onOpen }: { workspace: Workspace; current: boolean; lastAt?: string; now: number; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-current={current ? "true" : undefined}
      className="pressable flex min-h-16 w-full items-center gap-4 rounded-md px-3 text-left hover:bg-surface-2 pointer-fine:min-h-13"
    >
      <FolderClosed className={cx("size-5.5 shrink-0", current ? "text-signal" : "text-muted")} strokeWidth={1.5} aria-hidden="true" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-base">{workspace.name}</span>
        <span className="truncate font-mono text-xs text-subtle">{workspace.path}</span>
      </span>
      {lastAt ? (
        <time dateTime={lastAt} className="shrink-0 font-mono text-xs text-subtle tabular-nums">
          {shortAgo(lastAt, now)}
        </time>
      ) : null}
    </button>
  );
}
