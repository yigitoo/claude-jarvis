import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { chmodSync, closeSync, existsSync, openSync, readFileSync, statSync, writeSync } from "node:fs";
import { dirname } from "node:path";
import type { CreateVaultSecretRequest, PatchVaultSecretRequest, VaultReveal, VaultSecret, VaultSecretKind, VaultTotp } from "@superskill/protocol";
import { parseTotp, totpCode } from "./totp.js";
import { PRIVATE_FILE_MODE } from "../constants.js";
import type { JarvisDb } from "../db/database.js";
import { conflict, notFound, ProblemCode, ServiceError } from "../errors.js";
import { isoAt, systemClock, type Clock } from "../util/clock.js";
import { ensureDir } from "../util/fs.js";
import { newId as defaultNewId, type IdGenerator } from "../util/id.js";

const KEY_BYTES = 32;
const IV_BYTES = 12;
const ALGORITHM = "aes-256-gcm";

/**
 * The vault key: 32 random bytes in an owner-only file next to the database (never inside it,
 * so a copy of jarvis.db or its Litestream replica alone reveals nothing). Made on first use.
 * A key file others can read is tightened to 600; one of the wrong size is refused rather
 * than replaced, since replacing it would make every saved secret unreadable.
 */
export function loadOrCreateVaultKey(file: string): Buffer {
  if (!existsSync(file)) {
    ensureDir(dirname(file));
    const key = randomBytes(KEY_BYTES);
    try {
      // wx: never overwrite a key another process made a moment ago.
      const fd = openSync(file, "wx", PRIVATE_FILE_MODE);
      try {
        writeSync(fd, key);
      } finally {
        closeSync(fd);
      }
      return key;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
    }
  }
  if ((statSync(file).mode & 0o077) !== 0) chmodSync(file, PRIVATE_FILE_MODE);
  const key = readFileSync(file);
  if (key.length !== KEY_BYTES) throw new Error(`The vault key ${file} is not ${KEY_BYTES} bytes: refusing to use it (saved secrets need the original key).`);
  return key;
}

interface Row {
  id: string;
  user_id: string;
  name: string;
  kind: VaultSecretKind;
  key_id: string;
  iv: Uint8Array;
  tag: Uint8Array;
  data: Uint8Array;
  length: number;
  created_at: string;
  updated_at: string;
  url: string | null;
  username: string | null;
  extra_iv: Uint8Array | null;
  extra_tag: Uint8Array | null;
  extra: Uint8Array | null;
  has_totp: number;
  has_notes: number;
  auto_fill: number;
  used_at: string | null;
}

/** The second encrypted blob: what a login keeps besides its password. */
interface Extra {
  totp?: string;
  notes?: string;
}

export interface VaultDeps {
  db: JarvisDb;
  /** The key, or where to keep it. */
  key: Buffer | string;
  clock?: Clock;
  newId?: IdGenerator;
  /** Connections using a secret, for VaultSecret.usedBy and the delete guard. */
  usedBy?: (userId: string, secretId: string) => { id: string; name: string }[];
}

/**
 * Secrets encrypted at rest with AES-256-GCM. Each value has its own random IV, and is bound to
 * its owner and id as additional data: a row copied to another user, or onto another secret,
 * fails to decrypt instead of leaking. The API lists names and metadata. Plaintext leaves through
 * reveal() (the daemon's own use: opening a database connection) and revealItem() (you asked to
 * see or copy it in the app, which confirms first; the route is audited). An authenticator key
 * never leaves: totp() gives the current code.
 */
export class Vault {
  private readonly key: Buffer;
  private readonly keyId: string;
  private readonly clock: Clock;
  private readonly newId: IdGenerator;

  constructor(private readonly deps: VaultDeps) {
    this.key = typeof deps.key === "string" ? loadOrCreateVaultKey(deps.key) : deps.key;
    if (this.key.length !== KEY_BYTES) throw new Error("vault key must be 32 bytes");
    this.keyId = createHash("sha256").update(this.key).digest("hex").slice(0, 12);
    this.clock = deps.clock ?? systemClock;
    this.newId = deps.newId ?? defaultNewId;
  }

  private aad(userId: string, id: string, part = ""): Buffer {
    return Buffer.from(`jarvis-vault:v1:${userId}:${id}${part}`, "utf8");
  }

  private seal(userId: string, id: string, value: string, part = ""): { iv: Buffer; tag: Buffer; data: Buffer } {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv(ALGORITHM, this.key, iv);
    cipher.setAAD(this.aad(userId, id, part));
    const data = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
    return { iv, tag: cipher.getAuthTag(), data };
  }

  private open(row: Row, part: "" | ":extra" = ""): string {
    if (row.key_id !== this.keyId) throw new ServiceError(409, ProblemCode.conflict, "Vault key changed", `The secret "${row.name}" was saved with another vault key. Save its value again in Settings › Vault.`);
    const [iv, tag, data] = part ? [row.extra_iv, row.extra_tag, row.extra] : [row.iv, row.tag, row.data];
    if (!iv || !tag || !data) return "";
    try {
      const decipher = createDecipheriv(ALGORITHM, this.key, Buffer.from(iv));
      decipher.setAAD(this.aad(row.user_id, row.id, part));
      decipher.setAuthTag(Buffer.from(tag));
      return Buffer.concat([decipher.update(Buffer.from(data)), decipher.final()]).toString("utf8");
    } catch {
      throw new ServiceError(409, ProblemCode.conflict, "Secret unreadable", `The secret "${row.name}" could not be decrypted. Save its value again in Settings › Vault.`);
    }
  }

  private row(userId: string, id: string): Row {
    const row = this.deps.db.one<Row>("SELECT * FROM vault_secrets WHERE id = ? AND user_id = ?", id, userId);
    if (!row) throw notFound(`Secret ${id}`);
    return row;
  }

  private toWire(row: Row): VaultSecret {
    return {
      id: row.id,
      name: row.name,
      kind: row.kind,
      length: row.length,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      usedBy: this.deps.usedBy?.(row.user_id, row.id) ?? [],
      url: row.url,
      username: row.username,
      hasTotp: !!row.has_totp,
      hasNotes: !!row.has_notes,
      autoFill: !!row.auto_fill,
      usedAt: row.used_at,
    };
  }

  private extraOf(row: Row): Extra {
    const text = this.open(row, ":extra");
    if (!text) return {};
    try {
      return JSON.parse(text) as Extra;
    } catch {
      return {};
    }
  }

  /** Writes the extra blob (TOTP key, notes) after checking the key reads as an authenticator key. */
  private writeExtra(userId: string, id: string, extra: Extra): void {
    if (extra.totp) {
      try {
        parseTotp(extra.totp);
      } catch (e) {
        throw new ServiceError(422, ProblemCode.validation, "Not an authenticator key", (e as Error).message);
      }
    }
    const clean: Extra = { ...(extra.totp ? { totp: extra.totp } : {}), ...(extra.notes ? { notes: extra.notes } : {}) };
    const sealed = Object.keys(clean).length ? this.seal(userId, id, JSON.stringify(clean), ":extra") : null;
    this.deps.db.run(
      "UPDATE vault_secrets SET extra_iv = ?, extra_tag = ?, extra = ?, has_totp = ?, has_notes = ? WHERE id = ?",
      sealed?.iv ?? null, sealed?.tag ?? null, sealed?.data ?? null, clean.totp ? 1 : 0, clean.notes ? 1 : 0, id,
    );
  }

  list(userId: string): VaultSecret[] {
    return this.deps.db.all<Row>("SELECT * FROM vault_secrets WHERE user_id = ? ORDER BY name COLLATE NOCASE, created_at", userId).map((r) => this.toWire(r));
  }

  get(userId: string, id: string): VaultSecret {
    return this.toWire(this.row(userId, id));
  }

  has(userId: string, id: string): boolean {
    return !!this.deps.db.one("SELECT 1 AS x FROM vault_secrets WHERE id = ? AND user_id = ?", id, userId);
  }

  create(userId: string, req: CreateVaultSecretRequest): VaultSecret {
    const id = this.newId("vs");
    const at = isoAt(this.clock.now());
    const { iv, tag, data } = this.seal(userId, id, req.value);
    this.deps.db.tx(() => {
      this.deps.db.run(
        "INSERT INTO vault_secrets (id, user_id, name, kind, key_id, iv, tag, data, length, created_at, updated_at, url, username, auto_fill) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        id, userId, req.name, req.kind ?? "other", this.keyId, iv, tag, data, req.value.length, at, at, req.url || null, req.username || null, req.autoFill ? 1 : 0,
      );
      if (req.totp || req.notes) this.writeExtra(userId, id, { totp: req.totp, notes: req.notes });
    });
    return this.get(userId, id);
  }

  update(userId: string, id: string, req: PatchVaultSecretRequest): VaultSecret {
    const row = this.row(userId, id);
    const at = isoAt(this.clock.now());
    this.deps.db.tx(() => {
      if (req.name !== undefined || req.kind !== undefined) this.deps.db.run("UPDATE vault_secrets SET name = ?, kind = ?, updated_at = ? WHERE id = ?", req.name ?? row.name, req.kind ?? row.kind, at, id);
      if (req.value !== undefined) {
        const { iv, tag, data } = this.seal(userId, id, req.value);
        this.deps.db.run("UPDATE vault_secrets SET key_id = ?, iv = ?, tag = ?, data = ?, length = ?, updated_at = ? WHERE id = ?", this.keyId, iv, tag, data, req.value.length, at, id);
      }
      if (req.url !== undefined || req.username !== undefined || req.autoFill !== undefined) {
        this.deps.db.run(
          "UPDATE vault_secrets SET url = ?, username = ?, auto_fill = ?, updated_at = ? WHERE id = ?",
          req.url !== undefined ? req.url || null : row.url, req.username !== undefined ? req.username || null : row.username, (req.autoFill ?? !!row.auto_fill) ? 1 : 0, at, id,
        );
      }
      if (req.totp !== undefined || req.notes !== undefined) {
        const prev = this.extraOf(row);
        this.writeExtra(userId, id, { totp: req.totp ?? prev.totp, notes: req.notes ?? prev.notes });
        this.deps.db.run("UPDATE vault_secrets SET updated_at = ? WHERE id = ?", at, id);
      }
    });
    return this.get(userId, id);
  }

  /** Refuses while a connection uses it, unless force (the connection itself is going). */
  delete(userId: string, id: string, force = false): void {
    this.row(userId, id);
    const users = this.deps.usedBy?.(userId, id) ?? [];
    if (!force && users.length) throw conflict(`Used by ${users.map((u) => u.name).join(", ")}: change or delete those connections first.`);
    this.deps.db.run("DELETE FROM vault_secrets WHERE id = ? AND user_id = ?", id, userId);
  }

  /** The plaintext, for the daemon's own use (opening a connection). */
  reveal(userId: string, id: string): string {
    return this.open(this.row(userId, id));
  }

  /** The value and notes, for you in the app (after its confirmation). Marks the item used. */
  revealItem(userId: string, id: string): VaultReveal {
    const row = this.row(userId, id);
    const out = { value: this.open(row), notes: this.extraOf(row).notes ?? null };
    this.deps.db.run("UPDATE vault_secrets SET used_at = ? WHERE id = ?", isoAt(this.clock.now()), id);
    return out;
  }

  /** The current authenticator code; the key itself never leaves the vault. */
  totp(userId: string, id: string): VaultTotp {
    const row = this.row(userId, id);
    const key = this.extraOf(row).totp;
    if (!key) throw notFound(`Authenticator key for ${row.name}`);
    const p = parseTotp(key);
    return { ...totpCode(p, this.clock.now()), period: p.period };
  }
}
