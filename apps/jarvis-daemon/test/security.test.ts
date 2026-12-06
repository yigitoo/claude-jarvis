import { describe, expect, it } from "vitest";
import { desktopPairLink } from "../src/cli/commands/pair.js";
import { join } from "node:path";
import { DeviceStore, generateToken, hashToken } from "../src/security/devices.js";
import { JarvisDb } from "../src/db/database.js";
import { readFileSync } from "node:fs";
import { PairingManager, generatePairCode } from "../src/security/pairing.js";
import { RateLimiter } from "../src/security/ratelimit.js";
import { redact, redactString } from "../src/security/redact.js";
import { digestsEqual, safeEqual } from "../src/util/crypto.js";
import { fileMode } from "../src/util/fs.js";
import { PAIR_CODE_ALPHABET, PAIR_CODE_LENGTH, PAIR_CODE_TTL_MS } from "../src/constants.js";
import { FakeClock, tmpDir } from "./helpers.js";

describe("tokens + device auth", () => {
  it("generates 32-byte base64url tokens and stores only SHA-256 hashes", () => {
    const { dir, cleanup } = tmpDir();
    const file = join(dir, "jarvis.db");
    const db = new JarvisDb(file);
    const store = new DeviceStore(db);
    const { device, token } = store.create("Pixel");
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(Buffer.from(token, "base64url")).toHaveLength(32);
    expect(device.tokenHash).toBe(hashToken(token));
    db.close();
    const again = new JarvisDb(file);
    expect(JSON.stringify(new DeviceStore(again).list())).not.toContain(token);
    // Nowhere in the database file either: only the hash is written.
    expect(readFileSync(file).includes(Buffer.from(token))).toBe(false);
    if (process.platform !== "win32") expect(fileMode(file)).toBe(0o600);
    again.close();
    cleanup();
  });

  it("authenticates, tracks lastSeenAt, and rejects after revoke", () => {
    const { dir, cleanup } = tmpDir();
    const clock = new FakeClock();
    const store = new DeviceStore(new JarvisDb(join(dir, "jarvis.db")), { clock });
    const { device, token } = store.create("Phone");
    expect(store.authenticate(generateToken())).toBeNull();
    expect(store.authenticate("short")).toBeNull();
    clock.advance(5000);
    expect(store.authenticate(token)?.id).toBe(device.id);
    expect(store.get(device.id)?.lastSeenAt).toBe(new Date(clock.t).toISOString());
    expect(store.revoke(device.id)).toBe(true);
    expect(store.revoke(device.id)).toBe(false);
    expect(store.authenticate(token)).toBeNull();
    expect(store.list()).toHaveLength(0);
    expect(store.list(true)).toHaveLength(1);
    cleanup();
  });

  it("binds each device to a user; a user lists and revokes only their own", () => {
    const store = new DeviceStore(new JarvisDb(":memory:"));
    const mine = store.create("Yiğit's phone", "yigit");
    const theirs = store.create("Efe's phone", "efe");
    expect(store.authenticate(theirs.token)?.userId).toBe("efe");
    expect(store.list(false, "yigit").map((d) => d.id)).toEqual([mine.device.id]);
    expect(store.revoke(theirs.device.id, "yigit")).toBe(false);
    expect(store.authenticate(theirs.token)?.id).toBe(theirs.device.id);
    expect(() => store.create("x", "nobody")).toThrow(/Unknown user/);
  });

  it("compares in constant time helpers correctly", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
    expect(safeEqual("abc", "abcd")).toBe(false);
    const h = hashToken("x".repeat(40));
    expect(digestsEqual(h, h)).toBe(true);
    expect(digestsEqual(h, hashToken("y".repeat(40)))).toBe(false);
    expect(digestsEqual(h, "abcd")).toBe(false);
  });
});

describe("pairing codes", () => {
  it("are 8 chars from the unambiguous alphabet", () => {
    for (let i = 0; i < 50; i++) {
      const c = generatePairCode();
      expect(c).toHaveLength(PAIR_CODE_LENGTH);
      for (const ch of c) expect(PAIR_CODE_ALPHABET).toContain(ch);
    }
  });

  it("are single use", () => {
    const pm = new PairingManager(new FakeClock());
    const { code } = pm.create();
    expect(pm.consume(code.toLowerCase())).toBe("yigit");
    expect(pm.consume(code)).toBeNull();
  });

  it("expire after 5 minutes", () => {
    const clock = new FakeClock();
    const pm = new PairingManager(clock);
    const { code, expiresAt } = pm.create();
    expect(expiresAt.getTime() - clock.t).toBe(PAIR_CODE_TTL_MS);
    clock.advance(PAIR_CODE_TTL_MS + 1);
    expect(pm.consume(code)).toBeNull();
    expect(pm.outstanding()).toBe(0);
  });

  it("reject wrong codes", () => {
    const pm = new PairingManager(new FakeClock());
    pm.create();
    expect(pm.consume("AAAAAAAA")).toBeNull();
  });

  it("carry the user the new device belongs to", () => {
    const pm = new PairingManager(new FakeClock());
    expect(pm.consume(pm.create("efe").code)).toBe("efe");
  });
});

describe("rate limiter", () => {
  it("allows N per window then blocks until the window slides", () => {
    const clock = new FakeClock();
    const rl = new RateLimiter(5, 60_000, clock);
    for (let i = 0; i < 5; i++) expect(rl.hit("ip")).toBe(true);
    expect(rl.hit("ip")).toBe(false);
    expect(rl.blocked("ip")).toBe(true);
    expect(rl.hit("other")).toBe(true);
    expect(rl.retryAfterSeconds("ip")).toBe(60);
    clock.advance(60_001);
    expect(rl.hit("ip")).toBe(true);
  });
});

describe("redaction", () => {
  it("removes env-style secrets, bearer tokens and known key shapes", () => {
    const s = redactString("export API_KEY=abc123 && curl -H 'Authorization: Bearer eyJabc.def.ghi' sk-ant-api03-XYZXYZXYZXYZ ghp_abcdefghijklmnopqrstuvwxyz0123");
    expect(s).not.toContain("abc123");
    expect(s).not.toContain("sk-ant-api03");
    expect(s).not.toContain("ghp_abcdefghij");
    expect(s).toContain("[REDACTED]");
  });

  it("deep-redacts secret-looking keys", () => {
    const out = redact({ command: "DB_PASSWORD=hunter2 npm start", nested: { token: "t0ps3cret", ok: "fine" } });
    expect(JSON.stringify(out)).not.toContain("hunter2");
    expect(JSON.stringify(out)).not.toContain("t0ps3cret");
    expect(out.nested.ok).toBe("fine");
  });
});

describe("desktop pair link", () => {
  it("builds jarvis://pair/<CODE>", () => {
    expect(desktopPairLink("ABCD2345")).toBe("jarvis://pair/ABCD2345");
  });
});
