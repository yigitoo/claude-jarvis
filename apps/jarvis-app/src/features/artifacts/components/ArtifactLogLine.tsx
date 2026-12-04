import { ChevronRight } from "lucide-react";
import type { Artifact } from "@superskill/protocol";
import { artifactRegistry } from "../registry";
import { openArtifact } from "../uiStore";

/** An artifact the task produced, as a row in the transcript. */
export function ArtifactLogLine({ artifact }: { artifact: Artifact }) {
  const { label, icon: Icon } = artifactRegistry[artifact.kind];
  return (
    <button
      type="button"
      onClick={() => openArtifact(artifact.id)}
      className="pressable flex min-h-14 w-full items-center gap-3 rounded-lg border border-line bg-surface px-3 py-2.5 text-left hover:border-line-strong"
    >
      <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-surface-2">
        <Icon className="size-4 text-muted" strokeWidth={1.75} aria-hidden="true" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-medium">{artifact.title}</span>
        <span className="text-xs text-muted">
          {label} · <span className="font-mono tabular-nums">v{artifact.version}</span>
        </span>
      </span>
      <span className="text-sm text-muted">Open</span>
      <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden="true" />
    </button>
  );
}
