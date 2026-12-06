import { Pin } from "lucide-react";
import type { Artifact } from "@superskill/protocol";
import { cx } from "../../../shared/lib/cx";
import { shortAgo } from "../../../shared/lib/format";
import { artifactRegistry } from "../registry";
import { ArtifactPreview } from "./ArtifactPreview";

/** An artifact as a folder card: a small tab on top, the kind, the title, a fine readout. */
export function ArtifactListItem({ artifact, selected, onOpen, now }: { artifact: Artifact; selected: boolean; onOpen: () => void; now: number }) {
  const { label, icon: Icon } = artifactRegistry[artifact.kind];
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-current={selected ? "true" : undefined}
      className={cx(
        "pressable relative mt-2 flex h-[calc(100%-0.5rem)] min-h-36 w-full flex-col gap-3 rounded-lg rounded-tl-none bg-folder p-4 text-left shadow-card hover:bg-surface-3",
        "before:absolute before:-top-2 before:left-0 before:h-2.5 before:w-16 before:rounded-t-md before:bg-inherit before:content-['']",
        selected && "outline-2 outline-signal",
      )}
    >
      {/* Every card the same size: a page preview for reports, the kind's icon on the same tile for the rest. */}
      {artifact.kind === "html" ? (
        <ArtifactPreview artifact={artifact} />
      ) : (
        <span aria-hidden="true" className="flex h-32 items-center justify-center rounded-md bg-surface-2 ring-1 ring-line/60">
          <Icon className="size-8 text-subtle" strokeWidth={1.25} />
        </span>
      )}
      <span className="flex items-start gap-2">
        <Icon className="mt-0.5 size-4.5 shrink-0 text-fg" strokeWidth={1.5} aria-hidden="true" />
        <span className="line-clamp-2 min-h-[2lh] flex-1 text-[15px] leading-snug font-medium">{artifact.title}</span>
        {artifact.pinned ? <Pin className="mt-1 size-3.5 shrink-0 text-muted" aria-label="Pinned" /> : null}
      </span>
      <span className="micro-label mt-auto flex items-center gap-1.5">
        <span>{label}</span>
        <span aria-hidden="true">·</span>
        <span>v{artifact.version}</span>
        <span aria-hidden="true">·</span>
        <time dateTime={artifact.updatedAt}>{shortAgo(artifact.updatedAt, now)}</time>
      </span>
    </button>
  );
}
