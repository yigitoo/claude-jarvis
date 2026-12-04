import { randomBytes, timingSafeEqual } from "node:crypto";
import type { Device } from "@superskill/protocol";
import { newId, nowIso, readJson, sha256Hex, writeJson } from "./util.js";

export interface DeviceRecord {
  id: string;
  name: string;
  /** hex SHA-256 of the bearer token; the token itself is never stored. */
  tokenHash: string;
  createdAt: string;
  lastSeenAt: string | null;
  revokedAt: string | null;
}

interface DevicesFile {
  version: 1;
  devices: DeviceRecord[];
}

/** 32 random bytes, base64url (43 chars). */
export function generateToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return sha256Hex(token);
}

/** Constant-time compare of two hex digests of equal length. */
export function digestsEqual(aHex: string, bHex: string): boolean {
  const a = Buffer.from(aHex, "hex");
  const b = Buffer.from(bHex, "hex");
  if (a.length !== b.length || a.length === 0) return false;
  return timingSafeEqual(a, b);
}

const LAST_SEEN_WRITE_INTERVAL_MS = 60_000;

export class DeviceStore {
  private devices: DeviceRecord[];
  private lastPersist = 0;
  private dirty = false;

  constructor(private readonly file: string) {
    this.devices = readJson<DevicesFile>(file, { version: 1, devices: [] }).devices ?? [];
  }

  /** Re-read from disk (used by the CLI when the daemon is not running). */
  reload(): void {
    this.devices = readJson<DevicesFile>(this.file, { version: 1, devices: [] }).devices ?? [];
  }

  private persist(): void {
    writeJson(this.file, { version: 1, devices: this.devices } satisfies DevicesFile);
    this.lastPersist = Date.now();
    this.dirty = false;
  }

  flush(): void {
    if (this.dirty) this.persist();
  }

  create(name: string): { device: DeviceRecord; token: string } {
    const token = generateToken();
    const device: DeviceRecord = {
      id: newId("d"),
      name,
      tokenHash: hashToken(token),
      createdAt: nowIso(),
      lastSeenAt: null,
      revokedAt: null,
    };
    this.devices.push(device);
    this.persist();
    return { device, token };
  }

  /**
   * Resolve a bearer token to an active device. Every stored hash is compared
   * (constant time each, no early exit) so timing does not reveal which device matched.
   */
  authenticate(token: string): DeviceRecord | null {
    if (!token || token.length < 32 || token.length > 256) return null;
    const h = hashToken(token);
    let match: DeviceRecord | null = null;
    for (const d of this.devices) {
      const eq = digestsEqual(h, d.tokenHash);
      if (eq && !d.revokedAt) match = d;
    }
    if (match) this.touch(match);
    return match;
  }

  private touch(d: DeviceRecord): void {
    d.lastSeenAt = nowIso();
    this.dirty = true;
    if (Date.now() - this.lastPersist > LAST_SEEN_WRITE_INTERVAL_MS) this.persist();
  }

  get(id: string): DeviceRecord | undefined {
    return this.devices.find((d) => d.id === id);
  }

  list(includeRevoked = false): DeviceRecord[] {
    return this.devices.filter((d) => includeRevoked || !d.revokedAt);
  }

  /** Revoke: returns false if unknown or already revoked. */
  revoke(id: string): boolean {
    const d = this.devices.find((x) => x.id === id && !x.revokedAt);
    if (!d) return false;
    d.revokedAt = nowIso();
    this.persist();
    return true;
  }

  toPublic(d: DeviceRecord, currentId: string | null): Device {
    return { id: d.id, name: d.name, createdAt: d.createdAt, lastSeenAt: d.lastSeenAt, current: d.id === currentId };
  }
}
