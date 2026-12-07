import { existsSync, readFileSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { AVATAR_MAX_BYTES, PREFS_MAX_BYTES, type User, type UserPrefs } from "@superskill/protocol";
import { ProblemCode, ServiceError } from "../errors.js";
import { ensureDir, writeFileAtomic } from "../util/fs.js";
import type { JarvisDb } from "./database.js";

/** What a picture's first bytes say it is; anything else is refused. */
export function imageType(b: Uint8Array): "image/png" | "image/jpeg" | "image/webp" | null {
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length > 12 && String.fromCharCode(...b.subarray(0, 4)) === "RIFF" && String.fromCharCode(...b.subarray(8, 12)) === "WEBP") return "image/webp";
  return null;
}

/** The people on this hub. Read-only from the API: users are seeded, not signed up. */
export class UserDirectory {
  constructor(
    private readonly db: JarvisDb,
    /** Profile pictures, one file per user id; null keeps none (tests that don't need them). */
    private readonly avatarDir: string | null = null,
  ) {}

  private file(id: string): string | null {
    // Ids are seeded [a-z0-9_-], but never let one name a path.
    return this.avatarDir && /^[a-z0-9][a-z0-9_-]*$/.test(id) ? join(this.avatarDir, id) : null;
  }

  private avatarAt(id: string): string | undefined {
    const f = this.file(id);
    return f && existsSync(f) ? statSync(f).mtime.toISOString() : undefined;
  }

  list(): User[] {
    return this.db.users().map((u) => {
      const at = this.avatarAt(u.id);
      return at ? { ...u, avatarAt: at } : u;
    });
  }

  get(id: string): User | undefined {
    return this.list().find((u) => u.id === id);
  }

  avatar(id: string): { bytes: Buffer; type: string } | null {
    const f = this.file(id);
    if (!f || !existsSync(f)) return null;
    const bytes = readFileSync(f);
    return { bytes, type: imageType(bytes) ?? "application/octet-stream" };
  }

  setAvatar(id: string, bytes: Buffer): void {
    const f = this.file(id);
    if (!f || !this.avatarDir) throw new ServiceError(404, ProblemCode.notFound, "No such user");
    if (bytes.length > AVATAR_MAX_BYTES) throw new ServiceError(413, ProblemCode.payloadTooLarge, "Picture too large", "A profile picture can be up to 256 KB.");
    if (!imageType(bytes)) throw new ServiceError(422, ProblemCode.validation, "Not a picture", "Use a PNG, JPEG or WebP image.");
    ensureDir(this.avatarDir);
    writeFileAtomic(f, bytes);
  }

  removeAvatar(id: string): void {
    const f = this.file(id);
    if (f) rmSync(f, { force: true });
  }

  /** A new display name; everyone sees it on the account row, the Hub and the feed. */
  rename(id: string, name: string): User {
    if (!this.db.userExists(id)) throw new ServiceError(404, ProblemCode.notFound, "No such user");
    this.db.run("UPDATE users SET name = ? WHERE id = ?", name.trim(), id);
    return this.get(id)!;
  }

  /** Their app preferences; none saved yet: empty, with no date. */
  prefs(id: string): UserPrefs {
    const row = this.db.one<{ data: string; updated_at: string }>("SELECT data, updated_at FROM user_prefs WHERE user_id = ?", id);
    if (!row) return { prefs: {}, updatedAt: null };
    try {
      return { prefs: JSON.parse(row.data) as Record<string, unknown>, updatedAt: row.updated_at };
    } catch {
      return { prefs: {}, updatedAt: null };
    }
  }

  setPrefs(id: string, prefs: Record<string, unknown>, at: Date = new Date()): UserPrefs {
    if (!this.db.userExists(id)) throw new ServiceError(404, ProblemCode.notFound, "No such user");
    const data = JSON.stringify(prefs);
    if (Buffer.byteLength(data) > PREFS_MAX_BYTES) throw new ServiceError(413, ProblemCode.payloadTooLarge, "Preferences too large", "Preferences can be up to 16 KB.");
    const updatedAt = at.toISOString();
    this.db.run("INSERT INTO user_prefs (user_id, data, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at", id, data, updatedAt);
    return { prefs, updatedAt };
  }
}
