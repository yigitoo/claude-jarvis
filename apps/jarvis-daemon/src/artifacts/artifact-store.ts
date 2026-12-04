import { existsSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { ArtifactSchema, IdSchema, type Artifact } from "@superskill/protocol";
import { ARTIFACT_MAX_BYTES } from "../constants.js";
import { isoAt, systemClock, type Clock } from "../util/clock.js";
import { readJson, writeFileAtomic, writeJson } from "../util/fs.js";
import { newId as defaultNewId, type IdGenerator } from "../util/id.js";
import { ARTIFACT_KINDS, type ArtifactKind } from "./kinds.js";

export class ArtifactError extends Error {
  override name = "ArtifactError";
}

export interface UpsertArtifactInput {
  /** Existing id = new version of that artifact. */
  id?: string;
  title: string;
  kind: ArtifactKind;
  content: unknown;
  placement?: Artifact["placement"];
  taskId: string | null;
  workspaceId: string | null;
}

const META_FILE = "meta.json";

/** ~/.jarvis/artifacts/<id>/{meta.json, v<n>.<ext>} - every version is kept. */
export class ArtifactStore {
  constructor(
    private readonly dir: string,
    private readonly clock: Clock = systemClock,
    private readonly newId: IdGenerator = defaultNewId,
  ) {}

  private metaPath(id: string): string {
    if (!IdSchema.safeParse(id).success) throw new ArtifactError(`Invalid artifact id: ${id}`);
    return join(this.dir, id, META_FILE);
  }

  private versionPath(a: Artifact): string {
    return join(this.dir, a.id, `v${a.version}.${ARTIFACT_KINDS[a.kind].ext}`);
  }

  meta(id: string): Artifact | null {
    const p = this.metaPath(id);
    const parsed = ArtifactSchema.safeParse(readJson<unknown>(p, null));
    return parsed.success ? parsed.data : null;
  }

  list(): Artifact[] {
    if (!existsSync(this.dir)) return [];
    return readdirSync(this.dir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && IdSchema.safeParse(d.name).success)
      .map((d) => this.meta(d.name))
      .filter((a): a is Artifact => a !== null)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  content(a: Artifact): unknown {
    return ARTIFACT_KINDS[a.kind].decode(readFileSync(this.versionPath(a), "utf8"));
  }

  upsert(input: UpsertArtifactInput): Artifact {
    const handler = ARTIFACT_KINDS[input.kind];
    const parsed = handler.parse(input.content);
    if (!parsed.ok) throw new ArtifactError(parsed.error);
    const encoded = handler.encode(parsed.value);
    if (Buffer.byteLength(encoded) > ARTIFACT_MAX_BYTES) throw new ArtifactError(`Artifact too large (max ${ARTIFACT_MAX_BYTES} bytes)`);
    const now = isoAt(this.clock.now());
    const prev = input.id ? this.meta(input.id) : null;
    if (input.id && !prev) throw new ArtifactError(`No such artifact: ${input.id}`);
    const artifact: Artifact = ArtifactSchema.parse({
      id: prev?.id ?? this.newId("art"),
      taskId: input.taskId ?? prev?.taskId ?? null,
      workspaceId: input.workspaceId ?? prev?.workspaceId ?? null,
      title: input.title,
      kind: input.kind,
      version: (prev?.version ?? 0) + 1,
      createdAt: prev?.createdAt ?? now,
      updatedAt: now,
      placement: input.placement ?? "panel",
      pinned: prev?.pinned ?? false,
    });
    writeFileAtomic(this.versionPath(artifact), encoded);
    writeJson(this.metaPath(artifact.id), artifact);
    return artifact;
  }

  setPinned(id: string, pinned: boolean): Artifact | null {
    const a = this.meta(id);
    if (!a) return null;
    const next = { ...a, pinned, updatedAt: isoAt(this.clock.now()) };
    writeJson(this.metaPath(id), next);
    return next;
  }

  delete(id: string): boolean {
    if (!this.meta(id)) return false;
    rmSync(join(this.dir, id), { recursive: true, force: true });
    return true;
  }
}
