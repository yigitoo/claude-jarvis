import { ChevronRight } from "lucide-react";
import type { Artifact } from "@superskill/protocol";
import { artifactRegistry } from "../registry";
import { openArtifact } from "../uiStore";

/** An artifact the task produced: a rich folder card in the thread. */
export function ArtifactLogLine({ artifact }: { artifact: Artifact }) {
  const { label, icon: Icon } = artifactRegistry[artifact.kind];
  return (
    <button
      type="button"
      onClick={() => openArtifact(artifact.id)}
      className="pressable flex min-h-16 w-full items-center gap-3.5 rounded-lg bg-folder px-3.5 py-3 text-left shadow-card hover:bg-surface-3"
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-surface-2">
        <Icon className="size-5 text-fg" strokeWidth={1.5} aria-hidden="true" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-sm font-medium">{artifact.title}</span>
        <span className="micro-label">
          {label} · v{artifact.version}
        </span>
      </span>
      <ChevronRight className="size-4.5 shrink-0 text-subtle" aria-hidden="true" />
    </button>
  );
}
