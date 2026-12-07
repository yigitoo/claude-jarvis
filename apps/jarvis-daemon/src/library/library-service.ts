import { createHash } from "node:crypto";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { basename, extname, join } from "node:path";
import {
  LIBRARY_CHANGED_ID,
  LIBRARY_CONTEXT_MAX_FILES,
  LIBRARY_FILE_MAX_BYTES,
  LIBRARY_THUMB_MAX_BYTES,
  LIBRARY_USER_MAX_BYTES,
  type Attachment,
  type LibraryFile,
  type LibraryFolder,
  type LibraryListing,
  type PatchLibraryFileRequest,
  type UploadLibraryFileRequest,
} from "@superskill/protocol";
import type { JarvisDb } from "../db/database.js";
import { ProblemCode, ServiceError, notFound } from "../errors.js";
import type { EventPublisher } from "../events/bus.js";
import { isoAt, systemClock, type Clock } from "../util/clock.js";
import { ensureDir, writeFileAtomic } from "../util/fs.js";
import { newId as defaultNewId, type IdGenerator } from "../util/id.js";

interface FileRow {
  id: string;
  user_id: string;
  name: string;
  media_type: string;
  size: number;
  sha256: string;
  folder_id: string | null;
  favorite: number;
  source: LibraryFile["source"];
  task_id: string | null;
  has_thumb: number;
  created_at: string;
  updated_at: string;
  used_at: string | null;
}

interface FolderRow {
  id: string;
  user_id: string;
  name: string;
  created_at: string;
}

export interface LibraryDeps {
  db: JarvisDb;
  dir: string;
  bus: EventPublisher;
  clock?: Clock;
  newId?: IdGenerator;
  /** Per-file and per-user caps (tests lower them). */
  maxFileBytes?: number;
  maxUserBytes?: number;
}

/** What a message gets from the library: images for the agent to look at, and a text preamble. */
export interface LibraryContext {
  attachments: Attachment[];
  preamble: string;
}

const MEDIA_TYPES: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".heic": "image/heic",
  ".pdf": "application/pdf",
  ".txt": "text/plain",
  ".md": "text/markdown",
  ".markdown": "text/markdown",
  ".csv": "text/csv",
  ".tsv": "text/tab-separated-values",
  ".json": "application/json",
  ".xml": "application/xml",
  ".yaml": "application/yaml",
  ".yml": "application/yaml",
  ".html": "text/html",
  ".htm": "text/html",
  ".css": "text/css",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".ts": "text/typescript",
  ".tsx": "text/typescript",
  ".jsx": "text/javascript",
  ".py": "text/x-python",
  ".rb": "text/x-ruby",
  ".go": "text/x-go",
  ".rs": "text/x-rust",
  ".java": "text/x-java",
  ".kt": "text/x-kotlin",
  ".swift": "text/x-swift",
  ".c": "text/x-c",
  ".h": "text/x-c",
  ".cpp": "text/x-c++",
  ".cs": "text/x-csharp",
  ".php": "text/x-php",
  ".sh": "text/x-shellscript",
  ".sql": "application/sql",
  ".toml": "application/toml",
  ".ini": "text/plain",
  ".log": "text/plain",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".zip": "application/zip",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".mp4": "video/mp4",
  ".mov": "video/quicktime",
};
const TEXT_TYPES = new Set(["application/json", "application/xml", "application/yaml", "application/sql", "application/toml", "image/svg+xml"]);
const VISION_TYPES = new Set<string>(["image/jpeg", "image/png", "image/webp"]);
const EXT_OF: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
/** Vision attachments the agent takes in one message (CreateTaskRequest.attachments max). */
const VISION_MAX = 4;
const VISION_MAX_BYTES = 5 * 1024 * 1024;
/** Text handed to the agent inline: per file and for the whole message. */
const TEXT_FILE_MAX_CHARS = 100_000;
const TEXT_TOTAL_MAX_CHARS = 200_000;

export function guessMediaType(name: string, given?: string): string {
  const fromName = MEDIA_TYPES[extname(name).toLowerCase()];
  const g = given?.trim().toLowerCase();
  if (g && /^[a-z0-9.+-]+\/[a-z0-9.+-]+$/.test(g) && g !== "application/octet-stream") return g;
  return fromName ?? "application/octet-stream";
}

export const isTextType = (mediaType: string): boolean => mediaType.startsWith("text/") || TEXT_TYPES.has(mediaType);

/** A file name is only a label: no folders, no dot-files, no control characters. */
export function cleanName(name: string): string {
  return basename(name.replace(/\\/g, "/")).replace(/^\.+/, "").replace(/[\u0000-\u001f]/g, "_").trim().slice(0, 200) || "file";
}

/** Text when it decodes cleanly as UTF-8 and has no NUL bytes. */
function asText(bytes: Buffer): string | null {
  try {
    const s = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return s.includes("\u0000") ? null : s;
  } catch {
    return null;
  }
}

/**
 * Each user's Library: every file they upload and every image they attach in a chat, kept on the
 * hub so all their devices see the same thing. Bytes live in <dir>/<user>/<id>; the rows say
 * whose they are, and every call checks it: another user's id answers 404 like a missing one.
 */
export class LibraryService {
  private readonly clock: Clock;
  private readonly newId: IdGenerator;
  private readonly maxFile: number;
  private readonly maxUser: number;

  constructor(private readonly d: LibraryDeps) {
    this.clock = d.clock ?? systemClock;
    this.newId = d.newId ?? defaultNewId;
    this.maxFile = d.maxFileBytes ?? LIBRARY_FILE_MAX_BYTES;
    this.maxUser = d.maxUserBytes ?? LIBRARY_USER_MAX_BYTES;
  }

  private userDir(userId: string): string {
    if (!/^[A-Za-z0-9_-]+$/.test(userId)) throw notFound("Library");
    return join(this.d.dir, userId);
  }

  private path(r: FileRow): string {
    return join(this.userDir(r.user_id), r.id);
  }

  private toFile(r: FileRow): LibraryFile {
    return {
      id: r.id,
      name: r.name,
      mediaType: r.media_type,
      size: r.size,
      folderId: r.folder_id,
      favorite: r.favorite === 1,
      source: r.source,
      taskId: r.task_id,
      hasThumb: r.has_thumb === 1,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      usedAt: r.used_at,
    };
  }

  private toFolder(r: FolderRow): LibraryFolder {
    return { id: r.id, name: r.name, createdAt: r.created_at };
  }

  private row(id: string, userId: string): FileRow {
    const r = this.d.db.one<FileRow>("SELECT * FROM library_files WHERE id = ? AND user_id = ?", id, userId);
    if (!r) throw notFound(`Library file ${id}`);
    return r;
  }

  private folder(id: string, userId: string): FolderRow {
    const r = this.d.db.one<FolderRow>("SELECT * FROM library_folders WHERE id = ? AND user_id = ?", id, userId);
    if (!r) throw notFound(`Library folder ${id}`);
    return r;
  }

  private changed(userId: string): void {
    this.d.bus.publish({ type: "changed", resource: "artifacts", id: LIBRARY_CHANGED_ID }, [userId]);
  }

  private usedBytes(userId: string): number {
    return this.d.db.one<{ n: number | null }>("SELECT SUM(size) AS n FROM library_files WHERE user_id = ?", userId)?.n ?? 0;
  }

  list(userId: string): LibraryListing {
    const files = this.d.db.all<FileRow>("SELECT * FROM library_files WHERE user_id = ? ORDER BY created_at DESC, id DESC", userId).map((r) => this.toFile(r));
    const folders = this.d.db.all<FolderRow>("SELECT * FROM library_folders WHERE user_id = ? ORDER BY name COLLATE NOCASE, id", userId).map((r) => this.toFolder(r));
    return { files, folders, usedBytes: files.reduce((n, f) => n + f.size, 0), maxBytes: this.maxUser };
  }

  get(id: string, userId: string): LibraryFile {
    return this.toFile(this.row(id, userId));
  }

  raw(id: string, userId: string): { file: LibraryFile; bytes: Buffer } {
    const r = this.row(id, userId);
    const p = this.path(r);
    if (!existsSync(p)) throw new ServiceError(410, ProblemCode.notFound, "No longer there", `${r.name} is missing on the hub.`);
    return { file: this.toFile(r), bytes: readFileSync(p) };
  }

  thumb(id: string, userId: string): Buffer {
    const r = this.row(id, userId);
    const p = `${this.path(r)}.thumb`;
    if (!r.has_thumb || !existsSync(p)) throw notFound(`Thumbnail for ${id}`);
    return readFileSync(p);
  }

  private store(userId: string, input: { name: string; bytes: Buffer; mediaType?: string; folderId?: string | null; source: LibraryFile["source"]; taskId?: string | null; thumb?: Buffer | null }): FileRow {
    if (input.bytes.length > this.maxFile) throw new ServiceError(413, ProblemCode.payloadTooLarge, "File too large", `Files in the Library can be up to ${Math.round(this.maxFile / 1024 / 1024)} MB.`);
    if (this.usedBytes(userId) + input.bytes.length > this.maxUser) throw new ServiceError(413, ProblemCode.payloadTooLarge, "Library full", "Your Library is full. Delete some files to make room.");
    if (input.folderId) this.folder(input.folderId, userId);
    const now = isoAt(this.clock.now());
    const name = cleanName(input.name);
    const row: FileRow = {
      id: this.newId("lib"),
      user_id: userId,
      name,
      media_type: guessMediaType(name, input.mediaType),
      size: input.bytes.length,
      sha256: createHash("sha256").update(input.bytes).digest("hex"),
      folder_id: input.folderId ?? null,
      favorite: 0,
      source: input.source,
      task_id: input.taskId ?? null,
      has_thumb: input.thumb && input.thumb.length > 0 && input.thumb.length <= LIBRARY_THUMB_MAX_BYTES ? 1 : 0,
      created_at: now,
      updated_at: now,
      used_at: null,
    };
    const dir = this.userDir(userId);
    ensureDir(dir);
    writeFileAtomic(join(dir, row.id), input.bytes);
    if (row.has_thumb && input.thumb) writeFileAtomic(join(dir, `${row.id}.thumb`), input.thumb);
    this.d.db.run(
      `INSERT INTO library_files (id, user_id, name, media_type, size, sha256, folder_id, favorite, source, task_id, has_thumb, created_at, updated_at, used_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      row.id, row.user_id, row.name, row.media_type, row.size, row.sha256, row.folder_id, row.favorite, row.source, row.task_id, row.has_thumb, row.created_at, row.updated_at, row.used_at,
    );
    return row;
  }

  upload(req: UploadLibraryFileRequest, userId: string): LibraryFile {
    const bytes = Buffer.from(req.data, "base64");
    const thumb = req.thumbnail ? Buffer.from(req.thumbnail, "base64") : null;
    const row = this.store(userId, { name: req.name, bytes, mediaType: req.mediaType, folderId: req.folderId ?? null, source: "upload", thumb });
    this.changed(userId);
    return this.toFile(row);
  }

  /**
   * Images attached in a chat land in the Library too, linked to that chat. The same picture sent
   * again (or one that came from the Library in the first place) is not stored twice. Never throws:
   * a full Library must not stop the message.
   */
  saveChatAttachments(userId: string, taskId: string, attachments: readonly Attachment[]): LibraryFile[] {
    const saved: LibraryFile[] = [];
    const day = isoAt(this.clock.now()).slice(0, 10);
    attachments.forEach((a, i) => {
      try {
        const bytes = Buffer.from(a.dataBase64, "base64");
        const sha = createHash("sha256").update(bytes).digest("hex");
        if (this.d.db.one("SELECT 1 AS x FROM library_files WHERE user_id = ? AND sha256 = ?", userId, sha)) return;
        const label = (a.caption ?? "").replace(/[^\p{L}\p{N} _-]+/gu, " ").trim().slice(0, 60) || "Chat image";
        const name = `${label} ${day}${attachments.length > 1 ? ` (${i + 1})` : ""}.${EXT_OF[a.mediaType] ?? "png"}`;
        saved.push(this.toFile(this.store(userId, { name, bytes, mediaType: a.mediaType, source: "chat", taskId })));
      } catch {
        // Too large or the Library is full: the chat still gets the image.
      }
    });
    if (saved.length) this.changed(userId);
    return saved;
  }

  patch(id: string, req: PatchLibraryFileRequest, userId: string): LibraryFile {
    const r = this.row(id, userId);
    if (req.folderId) this.folder(req.folderId, userId);
    const now = isoAt(this.clock.now());
    const next: FileRow = {
      ...r,
      name: req.name !== undefined ? cleanName(req.name) : r.name,
      folder_id: req.folderId !== undefined ? req.folderId : r.folder_id,
      favorite: req.favorite !== undefined ? (req.favorite ? 1 : 0) : r.favorite,
      used_at: req.used ? now : r.used_at,
      updated_at: req.name !== undefined || req.folderId !== undefined || req.favorite !== undefined ? now : r.updated_at,
    };
    this.d.db.run("UPDATE library_files SET name = ?, folder_id = ?, favorite = ?, used_at = ?, updated_at = ? WHERE id = ? AND user_id = ?", next.name, next.folder_id, next.favorite, next.used_at, next.updated_at, id, userId);
    this.changed(userId);
    return this.toFile(next);
  }

  delete(id: string, userId: string): void {
    const r = this.row(id, userId);
    this.d.db.run("DELETE FROM library_files WHERE id = ? AND user_id = ?", id, userId);
    rmSync(this.path(r), { force: true });
    rmSync(`${this.path(r)}.thumb`, { force: true });
    this.changed(userId);
  }

  createFolder(name: string, userId: string): LibraryFolder {
    const row: FolderRow = { id: this.newId("lfd"), user_id: userId, name: name.trim(), created_at: isoAt(this.clock.now()) };
    this.d.db.run("INSERT INTO library_folders (id, user_id, name, created_at) VALUES (?, ?, ?, ?)", row.id, row.user_id, row.name, row.created_at);
    this.changed(userId);
    return this.toFolder(row);
  }

  renameFolder(id: string, name: string, userId: string): LibraryFolder {
    const r = this.folder(id, userId);
    this.d.db.run("UPDATE library_folders SET name = ? WHERE id = ? AND user_id = ?", name.trim(), id, userId);
    this.changed(userId);
    return this.toFolder({ ...r, name: name.trim() });
  }

  /** The folder goes; its files stay, at the top level. */
  deleteFolder(id: string, userId: string): void {
    this.folder(id, userId);
    this.d.db.tx(() => {
      this.d.db.run("UPDATE library_files SET folder_id = NULL WHERE folder_id = ? AND user_id = ?", id, userId);
      this.d.db.run("DELETE FROM library_folders WHERE id = ? AND user_id = ?", id, userId);
    });
    this.changed(userId);
  }

  /**
   * Library files as context for one message. Pictures the agent can see go as vision attachments
   * (up to the message's limit, counting the ones already attached); text is handed over inline,
   * capped; anything else is named with its path on the hub. Marks them used. Unknown ids answer 404.
   */
  contextFor(ids: readonly string[], userId: string, alreadyAttached = 0): LibraryContext {
    const unique = [...new Set(ids)].slice(0, LIBRARY_CONTEXT_MAX_FILES);
    const rows = unique.map((id) => this.row(id, userId));
    const attachments: Attachment[] = [];
    const parts: string[] = [];
    let textLeft = TEXT_TOTAL_MAX_CHARS;
    const now = isoAt(this.clock.now());
    for (const r of rows) {
      const p = this.path(r);
      const present = existsSync(p);
      if (present && VISION_TYPES.has(r.media_type) && r.size <= VISION_MAX_BYTES && alreadyAttached + attachments.length < VISION_MAX) {
        attachments.push({ kind: "image", mediaType: r.media_type as Attachment["mediaType"], dataBase64: readFileSync(p).toString("base64"), caption: r.name });
        parts.push(`- ${r.name} (image, attached for you to look at)`);
        continue;
      }
      const text = present && (isTextType(r.media_type) || r.media_type === "application/octet-stream") && textLeft > 0 ? asText(readFileSync(p)) : null;
      if (text !== null) {
        const cap = Math.min(TEXT_FILE_MAX_CHARS, textLeft);
        const body = text.length > cap ? `${text.slice(0, cap)}\n… (cut: the file has ${text.length} characters; the whole file is at ${p})` : text;
        textLeft -= body.length;
        parts.push(`- ${r.name}:\n<library_file name="${r.name.replace(/"/g, "'")}">\n${body}\n</library_file>`);
        continue;
      }
      parts.push(`- ${r.name} (${r.media_type}, ${r.size} bytes): ${present ? `on the hub at ${p}` : "missing on the hub"}`);
    }
    if (rows.length) {
      this.d.db.tx(() => {
        for (const r of rows) this.d.db.run("UPDATE library_files SET used_at = ? WHERE id = ? AND user_id = ?", now, r.id, userId);
      });
      this.changed(userId);
    }
    const preamble = parts.length ? `The user attached ${parts.length} file(s) from their Library to this message:\n${parts.join("\n")}\n\n` : "";
    return { attachments, preamble };
  }
}
