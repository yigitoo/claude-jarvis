import { randomBytes } from "node:crypto";
import type { Device } from "@superskill/protocol";
import { LAST_SEEN_PERSIST_INTERVAL_MS, TOKEN_BYTES, TOKEN_MAX_LENGTH, TOKEN_MIN_LENGTH } from "../constants.js";
import { isoAt, systemClock, type Clock } from "../util/clock.js";
import { digestsEqual, sha256Hex } from "../util/crypto.js";
import { readJson, writeJson } from "../util/fs.js";
import { newId, type IdGenerator } from "../util/id.js";

/** Stored device: the protocol Device minus the per-request `current` flag, plus secrets metadata. */
export type DeviceRecord = Omit<Device, "current"> & {
  /** hex SHA-256 of the bearer token; the token itself is never stored. */
  tokenHash: string;
  revokedAt: string | null;
};

interface DevicesFile {
  version: 1;
  devices: DeviceRecord[];
}

export function generateToken(): string {
  return randomBytes(TOKEN_BYTES).toString("base64url");
}

export const hashToken = (token: string): string => sha256Hex(token);

export interface DeviceStoreDeps {
  clock?: Clock;
  newId?: IdGenerator;
}

/** devices.json: paired phones/desktops, bearer tokens stored as SHA-256 hashes only. */
export class DeviceStore {
  private devices: DeviceRecord[] = [];
  private lastPersist = 0;
  private dirty = false;
  private readonly clock: Clock;
  private readonly newId: IdGenerator;

  constructor(private readonly file: string, deps: DeviceStoreDeps = {}) {
    this.clock = deps.clock ?? systemClock;
    this.newId = deps.newId ?? newId;
    this.reload();
  }

  reload(): void {
    this.devices = readJson<DevicesFile>(this.file, { version: 1, devices: [] }).devices;
  }

  private persist(): void {
    writeJson(this.file, { version: 1, devices: this.devices } satisfies DevicesFile);
    this.lastPersist = this.clock.now();
    this.dirty = false;
  }

  flush(): void {
    if (this.dirty) this.persist();
  }

  create(name: string): { device: DeviceRecord; token: string } {
    const token = generateToken();
    const device: DeviceRecord = {
      id: this.newId("d"),
      name,
      tokenHash: hashToken(token),
      createdAt: isoAt(this.clock.now()),
      lastSeenAt: null,
      revokedAt: null,
    };
    this.devices.push(device);
    this.persist();
    return { device, token };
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
    this.dirty = true;
    if (this.clock.now() - this.lastPersist > LAST_SEEN_PERSIST_INTERVAL_MS) this.persist();
  }

  get(id: string): DeviceRecord | undefined {
    return this.devices.find((d) => d.id === id);
  }

  list(includeRevoked = false): DeviceRecord[] {
    return this.devices.filter((d) => includeRevoked || !d.revokedAt);
  }

  /** Returns false if unknown or already revoked. */
  revoke(id: string): boolean {
    const d = this.devices.find((x) => x.id === id && !x.revokedAt);
    if (!d) return false;
    d.revokedAt = isoAt(this.clock.now());
    this.persist();
    return true;
  }

  toPublic(d: DeviceRecord, currentId: string | null): Device {
    return { id: d.id, name: d.name, createdAt: d.createdAt, lastSeenAt: d.lastSeenAt, current: d.id === currentId };
  }
}
