import { Pin } from "lucide-react";
import type { Artifact } from "@superskill/protocol";
import { cx } from "../../../shared/lib/cx";
import { shortAgo } from "../../../shared/lib/format";
import { artifactRegistry } from "../registry";

export function ArtifactListItem({ artifact, selected, onOpen, now }: { artifact: Artifact; selected: boolean; onOpen: () => void; now: number }) {
  const { label, icon: Icon } = artifactRegistry[artifact.kind];
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-current={selected ? "true" : undefined}
      className={cx("pressable flex min-h-14 w-full items-start gap-3 rounded-md px-2 py-2.5 text-left hover:bg-surface-2", selected && "bg-surface-2")}
    >
      <Icon className="mt-0.5 size-4 shrink-0 text-muted" strokeWidth={1.75} aria-hidden="true" />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-sm font-medium">{artifact.title}</span>
        <span className="flex items-center gap-1.5 text-xs text-muted">
          {label} · <span className="font-mono tabular-nums">v{artifact.version}</span>
          {artifact.pinned ? <Pin className="size-3" aria-label="Pinned" /> : null}
        </span>
      </span>
      <time dateTime={artifact.updatedAt} className="mt-0.5 shrink-0 text-xs text-muted tabular-nums">
        {shortAgo(artifact.updatedAt, now)}
      </time>
    </button>
  );
}
