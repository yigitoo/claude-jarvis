import { existsSync, readFileSync, rmSync } from "node:fs";
import { basename, join } from "node:path";
import { HUB_FILE_MAX_BYTES, type HubActivity, type HubItem, type HubItemDetail, type ShareToHubRequest } from "@superskill/protocol";
import type { ArtifactService } from "../artifacts/artifact-service.js";
import type { BrainHub } from "../brain/brain-hub.js";
import type { JarvisDb } from "../db/database.js";
import type { LibraryService } from "../library/library-service.js";
import { ProblemCode, ServiceError, notFound } from "../errors.js";
import type { EventPublisher } from "../events/bus.js";
import { isoAt, systemClock, type Clock } from "../util/clock.js";
import { ensureDir, writeFileAtomic } from "../util/fs.js";
import { newId as defaultNewId, type IdGenerator } from "../util/id.js";

interface Row {
  id: string;
  kind: HubItem["kind"];
  ref: string;
  title: string;
  user_id: string;
  created_at: string;
  size: number | null;
  artifact_kind: string | null;
}

export interface HubDeps {
  db: JarvisDb;
  dir: string;
  artifacts: ArtifactService;
  brain: BrainHub;
  bus: EventPublisher;
  clock?: Clock;
  newId?: IdGenerator;
  /** For sharing a Library file (a copy goes on the Hub). */
  library?: LibraryService;
}

const ACTIVITY_KEEP = 500;

/**
 * The Hub: what the people on this Jarvis share with each other, by choice. You put one of your
 * own artifacts, memory pages or a file there; everyone can open it; only you can take it off.
 * Sharing reads your item as you (so nobody can share what isn't theirs) and the Hub then serves
 * it to everyone, without opening the rest of your artifacts or memory.
 */
export class HubService {
  private readonly clock: Clock;
  private readonly newId: IdGenerator;

  constructor(private readonly d: HubDeps) {
    this.clock = d.clock ?? systemClock;
    this.newId = d.newId ?? defaultNewId;
  }

  private name(userId: string): string {
    return this.d.db.users().find((u) => u.id === userId)?.name ?? userId;
  }

  private toItem(r: Row): HubItem {
    return {
      id: r.id,
      kind: r.kind,
      title: r.title,
      by: r.user_id,
      byName: this.name(r.user_id),
      createdAt: r.created_at,
      ...(r.artifact_kind ? { artifactKind: r.artifact_kind } : {}),
      ...(r.size !== null ? { size: r.size } : {}),
    };
  }

  private row(id: string): Row {
    const r = this.d.db.one<Row>("SELECT * FROM hub_items WHERE id = ?", id);
    if (!r) throw notFound(`Hub item ${id}`);
    return r;
  }

  list(): HubItem[] {
    return this.d.db.all<Row>("SELECT * FROM hub_items ORDER BY created_at DESC, id DESC").map((r) => this.toItem(r));
  }

  /** Every user may open every Hub item; the item is read as its owner. */
  get(id: string): HubItemDetail {
    const r = this.row(id);
    const item = this.toItem(r);
    if (r.kind === "doc") {
      const page = this.d.brain.for(r.user_id).get(r.ref);
      if (!page) throw new ServiceError(410, ProblemCode.notFound, "No longer there", `${r.title} was deleted by ${item.byName}.`);
      return { item, markdown: page.markdown };
    }
    if (r.kind === "artifact") {
      const artifact = this.d.artifacts.get(r.ref, r.user_id);
      if (!artifact) throw new ServiceError(410, ProblemCode.notFound, "No longer there", `${r.title} was deleted by ${item.byName}.`);
      return { item, artifact };
    }
    return { item };
  }

  /** A shared file's bytes, or a shared HTML artifact's page. */
  raw(id: string): { name: string; bytes: Buffer } {
    const r = this.row(id);
    if (r.kind === "file") {
      const file = join(this.d.dir, r.id, r.ref);
      if (!existsSync(file)) throw new ServiceError(410, ProblemCode.notFound, "No longer there");
      return { name: r.ref, bytes: readFileSync(file) };
    }
    if (r.kind === "artifact") {
      const html = this.d.artifacts.html(r.ref, r.user_id);
      if (html !== null) return { name: `${r.title}.html`, bytes: Buffer.from(html) };
    }
    throw notFound(`File for hub item ${id}`);
  }

  share(req: ShareToHubRequest, userId: string): HubItem {
    const now = isoAt(this.clock.now());
    const id = this.newId("hub");
    let row: Row;
    if (req.kind === "artifact") {
      const a = this.d.artifacts.get(req.id, userId)?.artifact;
      if (!a) throw notFound(`Artifact ${req.id}`);
      const already = this.d.db.one<Row>("SELECT * FROM hub_items WHERE kind = 'artifact' AND ref = ?", a.id);
      if (already) return this.toItem(already);
      row = { id, kind: "artifact", ref: a.id, title: a.title, user_id: userId, created_at: now, size: null, artifact_kind: a.kind };
    } else if (req.kind === "doc") {
      const page = this.d.brain.for(userId).get(req.slug);
      if (!page) throw notFound(`Memory page ${req.slug}`);
      const slug = page.page.slug;
      const already = this.d.db.one<Row>("SELECT * FROM hub_items WHERE kind = 'doc' AND ref = ? AND user_id = ?", slug, userId);
      if (already) return this.toItem(already);
      row = { id, kind: "doc", ref: slug, title: page.page.title, user_id: userId, created_at: now, size: null, artifact_kind: null };
    } else {
      let fileName: string;
      let bytes: Buffer;
      if (req.kind === "library") {
        if (!this.d.library) throw notFound(`Library file ${req.id}`);
        const own = this.d.library.raw(req.id, userId);
        fileName = own.file.name;
        bytes = own.bytes;
      } else {
        fileName = req.name;
        bytes = Buffer.from(req.data, "base64");
      }
      if (bytes.length > HUB_FILE_MAX_BYTES) throw new ServiceError(413, ProblemCode.payloadTooLarge, "File too large", "Files on the Hub can be up to 10 MB.");
      // The name is only a label on disk: no folders, no dot-files.
      const name = basename(fileName).replace(/^\.+/, "").replace(/[\u0000-\u001f/\\]/g, "_") || "file";
      ensureDir(join(this.d.dir, id));
      writeFileAtomic(join(this.d.dir, id, name), bytes);
      row = { id, kind: "file", ref: name, title: name, user_id: userId, created_at: now, size: bytes.length, artifact_kind: null };
    }
    this.d.db.run(
      "INSERT INTO hub_items (id, kind, ref, title, user_id, created_at, size, artifact_kind) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      row.id, row.kind, row.ref, row.title, row.user_id, row.created_at, row.size, row.artifact_kind,
    );
    const item = this.toItem(row);
    const others = this.d.db.users().map((u) => u.id).filter((u) => u !== userId);
    this.d.bus.publish({ type: "shared", kind: item.kind, id: item.id, title: item.title, by: userId, byName: item.byName }, others);
    this.d.bus.publish({ type: "changed", resource: "hub", id: item.id });
    this.note(userId, `shared ${item.kind === "doc" ? "a doc" : item.kind === "artifact" ? "an artifact" : "a file"}: ${item.title}`);
    return item;
  }

  /** Only the person who shared it takes it off (a file's copy goes too; your own item stays yours). */
  unshare(id: string, userId: string): void {
    const r = this.d.db.one<Row>("SELECT * FROM hub_items WHERE id = ?", id);
    if (!r || r.user_id !== userId) throw notFound(`Hub item ${id}`);
    this.d.db.run("DELETE FROM hub_items WHERE id = ?", id);
    if (r.kind === "file") rmSync(join(this.d.dir, r.id), { recursive: true, force: true });
    this.d.bus.publish({ type: "changed", resource: "hub", id });
    this.note(userId, `took ${r.title} off the Hub`);
  }

  /** An artifact or memory page that is deleted leaves the Hub with it. */
  forgetRef(kind: "artifact" | "doc", ref: string, userId?: string): void {
    const rows = this.d.db.all<Row>("SELECT * FROM hub_items WHERE kind = ? AND ref = ?", kind, ref).filter((r) => userId === undefined || r.user_id === userId);
    for (const r of rows) this.d.db.run("DELETE FROM hub_items WHERE id = ?", r.id);
    if (rows.length) this.d.bus.publish({ type: "changed", resource: "hub", id: null });
  }

  // ---------- activity ----------

  /** One line for everyone's feed. Callers pass only what all users may read. */
  note(userId: string, text: string): void {
    this.d.db.run("INSERT INTO activity (at, user_id, text) VALUES (?, ?, ?)", isoAt(this.clock.now()), userId, text);
    this.d.db.run("DELETE FROM activity WHERE id <= (SELECT MAX(id) FROM activity) - ?", ACTIVITY_KEEP);
    this.d.bus.publish({ type: "changed", resource: "hub", id: null });
  }

  activity(limit = 50): HubActivity[] {
    return this.d.db
      .all<{ at: string; user_id: string; text: string }>("SELECT at, user_id, text FROM activity ORDER BY id DESC LIMIT ?", limit)
      .map((a) => ({ at: a.at, by: a.user_id, byName: this.name(a.user_id), text: a.text }));
  }
}
