import { randomBytes } from "node:crypto";
import type { Device } from "@superskill/protocol";
import { LAST_SEEN_PERSIST_INTERVAL_MS, TOKEN_BYTES, TOKEN_MAX_LENGTH, TOKEN_MIN_LENGTH } from "../constants.js";
import { LEGACY_OWNER, type JarvisDb } from "../db/database.js";
import { isoAt, systemClock, type Clock } from "../util/clock.js";
import { digestsEqual, sha256Hex } from "../util/crypto.js";
import { newId, type IdGenerator } from "../util/id.js";

/** Stored device: the protocol Device minus the per-request `current` flag, plus secrets metadata. */
export type DeviceRecord = Omit<Device, "current" | "userId"> & {
  /** The user this device signs in as. */
  userId: string;
  /** hex SHA-256 of the bearer token; the token itself is never stored. */
  tokenHash: string;
  revokedAt: string | null;
};

export function generateToken(): string {
  return randomBytes(TOKEN_BYTES).toString("base64url");
}

export const hashToken = (token: string): string => sha256Hex(token);

export interface DeviceStoreDeps {
  clock?: Clock;
  newId?: IdGenerator;
}

interface Row {
  id: string;
  user_id: string;
  name: string;
  token_hash: string;
  created_at: string;
  last_seen_at: string | null;
  revoked_at: string | null;
}

const fromRow = (r: Row): DeviceRecord => ({ id: r.id, userId: r.user_id, name: r.name, tokenHash: r.token_hash, createdAt: r.created_at, lastSeenAt: r.last_seen_at, revokedAt: r.revoked_at });

/** Paired phones and computers, each bound to a user; bearer tokens stored as SHA-256 hashes only. */
export class DeviceStore {
  /** Kept in memory: every request scans all hashes in constant time. */
  private devices: DeviceRecord[] = [];
  private lastPersist = 0;
  private readonly seen = new Set<string>();
  private readonly clock: Clock;
  private readonly newId: IdGenerator;

  constructor(private readonly db: JarvisDb, deps: DeviceStoreDeps = {}) {
    this.clock = deps.clock ?? systemClock;
    this.newId = deps.newId ?? newId;
    this.reload();
  }

  reload(): void {
    this.devices = this.db.all<Row>("SELECT * FROM devices ORDER BY created_at, id").map(fromRow);
  }

  /** Writes the last-seen times collected since the last write. */
  flush(): void {
    if (!this.seen.size) return;
    this.db.tx(() => {
      for (const id of this.seen) {
        const d = this.get(id);
        if (d) this.db.run("UPDATE devices SET last_seen_at = ? WHERE id = ?", d.lastSeenAt, id);
      }
    });
    this.seen.clear();
    this.lastPersist = this.clock.now();
  }

  create(name: string, userId: string = LEGACY_OWNER): { device: DeviceRecord; token: string } {
    if (!this.db.userExists(userId)) throw new Error(`Unknown user: ${userId}`);
    const token = generateToken();
    const device: DeviceRecord = { id: this.newId("d"), userId, name, tokenHash: hashToken(token), createdAt: isoAt(this.clock.now()), lastSeenAt: null, revokedAt: null };
    this.db.run("INSERT INTO devices (id, user_id, name, token_hash, created_at) VALUES (?, ?, ?, ?, ?)", device.id, userId, name, device.tokenHash, device.createdAt);
    this.devices.push(device);
    return { device, token };
  }

  /** Imports a device paired before the database existed (migration only). */
  importRecord(d: DeviceRecord): void {
    this.db.run(
      "INSERT OR IGNORE INTO devices (id, user_id, name, token_hash, created_at, last_seen_at, revoked_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
      d.id,
      d.userId,
      d.name,
      d.tokenHash,
      d.createdAt,
      d.lastSeenAt,
      d.revokedAt,
    );
    this.reload();
  }

  /**
   * Resolve a bearer token to an active device. Every stored hash is compared in
   * constant time with no early exit, so timing does not reveal which device matched.
   */
  authenticate(token: string): DeviceRecord | null {
    if (token.length < TOKEN_MIN_LENGTH || token.length > TOKEN_MAX_LENGTH) return null;
    const h = hashToken(token);
    let match: DeviceRecord | null = null;
    for (const d of this.devices) {
      if (digestsEqual(h, d.tokenHash) && !d.revokedAt) match = d;
    }
    if (match) this.touch(match);
    return match;
  }

  private touch(d: DeviceRecord): void {
    d.lastSeenAt = isoAt(this.clock.now());
    this.seen.add(d.id);
    if (this.clock.now() - this.lastPersist > LAST_SEEN_PERSIST_INTERVAL_MS) this.flush();
  }

  get(id: string): DeviceRecord | undefined {
    return this.devices.find((d) => d.id === id);
  }

  /** All devices, or one user's. */
  list(includeRevoked = false, userId?: string): DeviceRecord[] {
    return this.devices.filter((d) => (includeRevoked || !d.revokedAt) && (!userId || d.userId === userId));
  }

  /** Returns false if unknown, already revoked, or (with userId) another user's device. */
  revoke(id: string, userId?: string): boolean {
    const d = this.devices.find((x) => x.id === id && !x.revokedAt && (!userId || x.userId === userId));
    if (!d) return false;
    d.revokedAt = isoAt(this.clock.now());
    this.db.run("UPDATE devices SET revoked_at = ? WHERE id = ?", d.revokedAt, id);
    return true;
  }

  toPublic(d: DeviceRecord, currentId: string | null): Device {
    return { id: d.id, name: d.name, createdAt: d.createdAt, lastSeenAt: d.lastSeenAt, current: d.id === currentId, userId: d.userId };
  }
}
