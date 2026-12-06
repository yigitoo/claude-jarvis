import type { Artifact, ArtifactContent } from "@superskill/protocol";
import type { EventPublisher } from "../events/bus.js";
import { ArtifactError, type ArtifactStore, type UpsertArtifactInput } from "./artifact-store.js";

export interface ArtifactFilter {
  taskId?: string;
  pinned?: boolean;
}

/**
 * Who an artifact belongs to. The daemon records it once, from the task that showed it, so a pinned
 * artifact keeps its owner after its chat is deleted. Absent (the stdio `jarvis mcp` process, which
 * only writes and then asks the daemon to announce), every artifact is visible.
 */
export interface ArtifactOwners {
  /** The recorded owner, recording it from the artifact's task the first time. */
  of(a: Artifact): string;
  forget(id: string): void;
  /** The owner of a task, so a task can only update its own user's artifacts. */
  taskOwner(taskId: string): string | null;
}

/** Artifact use cases: store + live events, each user seeing only their own. */
export class ArtifactService {
  constructor(
    private readonly store: ArtifactStore,
    private readonly bus: EventPublisher,
    private readonly owners?: ArtifactOwners,
  ) {}

  private mine(a: Artifact, as?: string): boolean {
    return as === undefined || !this.owners || this.owners.of(a) === as;
  }

  private meta(id: string, as?: string): Artifact | null {
    const a = this.store.meta(id);
    return a && this.mine(a, as) ? a : null;
  }

  list(f: ArtifactFilter, as?: string): Artifact[] {
    return this.store.list().filter((a) => (f.taskId === undefined || a.taskId === f.taskId) && (f.pinned === undefined || a.pinned === f.pinned) && this.mine(a, as));
  }

  get(id: string, as?: string): ArtifactContent | null {
    const artifact = this.meta(id, as);
    if (!artifact) return null;
    return { artifact, content: artifact.kind === "html" ? null : this.store.content(artifact) };
  }

  /** Raw HTML for the sandboxed /view route; null if missing, not html or someone else's. */
  html(id: string, as?: string): string | null {
    const a = this.meta(id, as);
    return a && a.kind === "html" ? String(this.store.content(a)) : null;
  }

  /** `as` given: only an update of your own artifact (an unknown id stays the store's error). */
  show(input: UpsertArtifactInput, as?: string): Artifact {
    const who = as ?? (input.taskId ? (this.owners?.taskOwner(input.taskId) ?? undefined) : undefined);
    if (input.id && who !== undefined) {
      const prev = this.store.meta(input.id);
      if (prev && !this.mine(prev, who)) throw new ArtifactError(`No such artifact: ${input.id}`);
    }
    return this.announce(this.store.upsert(input));
  }

  setPinned(id: string, pinned: boolean, as?: string): Artifact | null {
    if (!this.meta(id, as)) return null;
    const a = this.store.setPinned(id, pinned);
    return a ? this.announce(a) : null;
  }

  delete(id: string, as?: string): boolean {
    const a = this.meta(id, as);
    if (!a) return false;
    const audience = this.audience(a);
    const ok = this.store.delete(id);
    if (ok) {
      this.bus.publish({ type: "artifact.deleted", artifactId: id }, audience);
      this.owners?.forget(id);
    }
    return ok;
  }

  /** Re-publish an artifact written by another process (e.g. `jarvis mcp`). */
  announceById(id: string): Artifact | null {
    const a = this.store.meta(id);
    return a ? this.announce(a) : null;
  }

  private audience(a: Artifact): string[] | undefined {
    return this.owners ? [this.owners.of(a)] : undefined;
  }

  private announce(a: Artifact): Artifact {
    this.bus.publish({ type: "artifact.updated", artifact: a }, this.audience(a));
    return a;
  }
}
