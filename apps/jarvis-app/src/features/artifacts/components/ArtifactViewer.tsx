import { Pin, PinOff, Trash2, X } from "lucide-react";
import type { Artifact } from "@superskill/protocol";
import { cx } from "../../../shared/lib/cx";
import { shortAgo } from "../../../shared/lib/format";
import { IconButton } from "../../../shared/ui/IconButton";
import { useDeleteArtifact, usePinArtifact } from "../hooks/useArtifacts";
import { useVersionTick } from "../hooks/useVersionTick";
import { artifactRegistry } from "../registry";
import { ArtifactBody } from "./ArtifactBody";

/** Header (kind, version, pin, delete, close) + the live body. Re-renders in place on updates. */
export function ArtifactViewer({ artifact, onClose }: { artifact: Artifact; onClose?: () => void }) {
  const pin = usePinArtifact();
  const del = useDeleteArtifact();
  const ticking = useVersionTick(artifact.version);
  const { label, icon: Icon } = artifactRegistry[artifact.kind];

  const confirmDelete = () => {
    if (window.confirm(`Delete "${artifact.title}"? This removes it on the computer too.`)) del.mutate(artifact.id);
  };

  return (
    <section aria-label={artifact.title} className="flex h-full min-h-0 flex-col bg-bg">
      <header data-tauri-drag-region className="flex min-h-14 shrink-0 items-center gap-2 border-b border-line pr-2 pl-4 wide:pl-5 shell:min-h-(--titlebar-h)">
        <Icon className="size-4 shrink-0 text-muted" strokeWidth={1.75} aria-hidden="true" />
        <div className="min-w-0 flex-1 py-2">
          <h2 className="truncate text-base font-semibold tracking-tight">{artifact.title}</h2>
          <p className="micro-label flex items-center gap-1.5">
            <span>{label}</span>
            <span aria-hidden="true">·</span>
            <span
              aria-live="polite"
              className={cx("rounded-sm px-1 tabular-nums transition-colors duration-700", ticking && "bg-signal-soft text-signal-text duration-150")}
            >
              v{artifact.version}
            </span>
            <span aria-hidden="true">·</span>
            <time dateTime={artifact.updatedAt}>updated {shortAgo(artifact.updatedAt)}</time>
          </p>
        </div>
        <IconButton label={artifact.pinned ? "Unpin" : "Pin"} aria-pressed={artifact.pinned} onClick={() => pin.mutate(artifact)}>
          {artifact.pinned ? <PinOff className="size-4.5" strokeWidth={1.75} aria-hidden="true" /> : <Pin className="size-4.5" strokeWidth={1.75} aria-hidden="true" />}
        </IconButton>
        <IconButton label="Delete" onClick={confirmDelete}>
          <Trash2 className="size-4.5" strokeWidth={1.75} aria-hidden="true" />
        </IconButton>
        {onClose ? (
          <IconButton label="Close" onClick={onClose}>
            <X className="size-5 pointer-fine:size-4.5" aria-hidden="true" />
          </IconButton>
        ) : null}
      </header>
      <div className="min-h-0 flex-1 overflow-auto">
        <ArtifactBody artifact={artifact} />
      </div>
    </section>
  );
}
