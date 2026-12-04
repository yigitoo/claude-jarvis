import type { Artifact, ArtifactContent } from "@superskill/protocol";
import type { EventPublisher } from "../events/bus.js";
import type { ArtifactStore, UpsertArtifactInput } from "./artifact-store.js";

export interface ArtifactFilter {
  taskId?: string;
  pinned?: boolean;
}

/** Artifact use cases: store + live events. */
export class ArtifactService {
  constructor(
    private readonly store: ArtifactStore,
    private readonly bus: EventPublisher,
  ) {}

  list(f: ArtifactFilter): Artifact[] {
    return this.store.list().filter((a) => (f.taskId === undefined || a.taskId === f.taskId) && (f.pinned === undefined || a.pinned === f.pinned));
  }

  get(id: string): ArtifactContent | null {
    const artifact = this.store.meta(id);
    if (!artifact) return null;
    return { artifact, content: artifact.kind === "html" ? null : this.store.content(artifact) };
  }

  /** Raw HTML for the sandboxed /view route; null if missing or not html. */
  html(id: string): string | null {
    const a = this.store.meta(id);
    return a && a.kind === "html" ? String(this.store.content(a)) : null;
  }

  show(input: UpsertArtifactInput): Artifact {
    return this.announce(this.store.upsert(input));
  }

  setPinned(id: string, pinned: boolean): Artifact | null {
    const a = this.store.setPinned(id, pinned);
    return a ? this.announce(a) : null;
  }

  delete(id: string): boolean {
    const ok = this.store.delete(id);
    if (ok) this.bus.publish({ type: "artifact.deleted", artifactId: id });
    return ok;
  }

  /** Re-publish an artifact written by another process (e.g. `jarvis mcp`). */
  announceById(id: string): Artifact | null {
    const a = this.store.meta(id);
    return a ? this.announce(a) : null;
  }

  private announce(a: Artifact): Artifact {
    this.bus.publish({ type: "artifact.updated", artifact: a });
    return a;
  }
}
