import { randomBytes } from "node:crypto";
import { readFileSync, statSync, writeFileSync, chmodSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { JarvisDb } from "../src/db/database.js";
import { loadOrCreateVaultKey, Vault } from "../src/vault/vault.js";
import { tmpDir } from "./helpers.js";

const cleanups: Array<() => void> = [];
afterEach(() => {
  for (const c of cleanups.splice(0)) c();
});

function setup() {
  const t = tmpDir();
  const db = new JarvisDb(join(t.dir, "jarvis.db"));
  const keyFile = join(t.dir, "vault.key");
  cleanups.push(() => {
    db.close();
    t.cleanup();
  });
  return { db, keyFile, vault: new Vault({ db, key: keyFile }), dir: t.dir };
}

describe("vault", () => {
  it("round-trips a secret and lists only its metadata", () => {
    const { vault } = setup();
    const s = vault.create("yigit", { name: "prod db", kind: "password", value: "hunter2-ü" });
    expect(vault.reveal("yigit", s.id)).toBe("hunter2-ü");
    const listed = vault.list("yigit");
    expect(listed).toHaveLength(1);
    expect(listed[0]).toMatchObject({ id: s.id, name: "prod db", kind: "password", length: 9 });
    expect(JSON.stringify(listed)).not.toContain("hunter2");
  });

  it("stores ciphertext, never the value, with a fresh IV each time", () => {
    const { vault, db } = setup();
    const a = vault.create("yigit", { name: "a", kind: "password", value: "same-value-1234" });
    const b = vault.create("yigit", { name: "b", kind: "password", value: "same-value-1234" });
    const rows = db.all<{ iv: Uint8Array; data: Uint8Array }>("SELECT iv, data FROM vault_secrets");
    for (const r of rows) expect(Buffer.from(r.data).toString("utf8")).not.toContain("same-value");
    expect(Buffer.from(rows[0]!.iv).equals(Buffer.from(rows[1]!.iv))).toBe(false);
    expect(Buffer.from(rows[0]!.data).equals(Buffer.from(rows[1]!.data))).toBe(false);
    expect(vault.reveal("yigit", a.id)).toBe(vault.reveal("yigit", b.id));
    // The database file itself holds no plaintext either.
    expect(readFileSync(db.file).includes(Buffer.from("same-value-1234"))).toBe(false);
  });

  it("keeps users apart: another user's id is not found", () => {
    const { vault } = setup();
    const s = vault.create("yigit", { name: "mine", kind: "token", value: "tok" });
    expect(vault.list("efe")).toEqual([]);
    expect(() => vault.reveal("efe", s.id)).toThrow(/not found/);
    expect(() => vault.update("efe", s.id, { value: "x" })).toThrow(/not found/);
    expect(() => vault.delete("efe", s.id)).toThrow(/not found/);
    expect(vault.reveal("yigit", s.id)).toBe("tok");
  });

  it("binds ciphertext to its owner and id: a copied row does not decrypt", () => {
    const { vault, db } = setup();
    const s = vault.create("yigit", { name: "mine", kind: "password", value: "secret" });
    const other = vault.create("efe", { name: "theirs", kind: "password", value: "other" });
    // Someone with database access moves yigit's ciphertext onto efe's row.
    db.run("UPDATE vault_secrets SET iv = (SELECT iv FROM vault_secrets WHERE id = ?), tag = (SELECT tag FROM vault_secrets WHERE id = ?), data = (SELECT data FROM vault_secrets WHERE id = ?) WHERE id = ?", s.id, s.id, s.id, other.id);
    expect(() => vault.reveal("efe", other.id)).toThrow(/could not be decrypted/);
  });

  it("detects tampering", () => {
    const { vault, db } = setup();
    const s = vault.create("yigit", { name: "x", kind: "password", value: "abcdef" });
    const row = db.one<{ data: Uint8Array }>("SELECT data FROM vault_secrets WHERE id = ?", s.id)!;
    const flipped = Buffer.from(row.data);
    flipped[0] = flipped[0]! ^ 1;
    db.run("UPDATE vault_secrets SET data = ? WHERE id = ?", flipped, s.id);
    expect(() => vault.reveal("yigit", s.id)).toThrow(/could not be decrypted/);
  });

  it("makes the key file owner-only, reuses it, and tightens loose permissions", () => {
    const { keyFile, db } = setup();
    const k1 = loadOrCreateVaultKey(keyFile);
    expect(k1).toHaveLength(32);
    expect(statSync(keyFile).mode & 0o777).toBe(0o600);
    expect(loadOrCreateVaultKey(keyFile).equals(k1)).toBe(true);
    chmodSync(keyFile, 0o644);
    loadOrCreateVaultKey(keyFile);
    expect(statSync(keyFile).mode & 0o777).toBe(0o600);
    // A second vault on the same key reads what the first wrote (a daemon restart).
    const a = new Vault({ db, key: keyFile });
    const s = a.create("yigit", { name: "x", kind: "other", value: "persist" });
    expect(new Vault({ db, key: keyFile }).reveal("yigit", s.id)).toBe("persist");
  });

  it("refuses a key file of the wrong size instead of replacing it", () => {
    const { keyFile } = setup();
    writeFileSync(keyFile, "short", { mode: 0o600 });
    expect(() => loadOrCreateVaultKey(keyFile)).toThrow(/not 32 bytes/);
    expect(readFileSync(keyFile, "utf8")).toBe("short");
  });

  it("says so when a secret was saved with another key", () => {
    const { db, keyFile } = setup();
    const s = new Vault({ db, key: keyFile }).create("yigit", { name: "old", kind: "password", value: "v" });
    expect(() => new Vault({ db, key: randomBytes(32) }).reveal("yigit", s.id)).toThrow(/another vault key/);
  });

  it("updates name and value, and guards secrets in use", () => {
    const { db, keyFile } = setup();
    let used = true;
    const vault = new Vault({ db, key: keyFile, usedBy: () => (used ? [{ id: "db_1", name: "Prod" }] : []) });
    const s = vault.create("yigit", { name: "x", kind: "password", value: "one" });
    const u = vault.update("yigit", s.id, { name: "y", value: "two-two" });
    expect(u).toMatchObject({ name: "y", length: 7, usedBy: [{ id: "db_1", name: "Prod" }] });
    expect(vault.reveal("yigit", s.id)).toBe("two-two");
    expect(() => vault.delete("yigit", s.id)).toThrow(/Used by Prod/);
    used = false;
    vault.delete("yigit", s.id);
    expect(vault.list("yigit")).toEqual([]);
  });
});

describe("vault logins", () => {
  it("keeps a website login: address and username in the clear, password, key and notes encrypted", () => {
    const { vault, db } = setup();
    const s = vault.create("yigit", { name: "GitHub", kind: "login", value: "gh-pass-1", url: "https://github.com/login", username: "yigit", totp: "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ", notes: "recovery: in drawer" });
    expect(s).toMatchObject({ kind: "login", url: "https://github.com/login", username: "yigit", hasTotp: true, hasNotes: true, autoFill: false });
    const raw = JSON.stringify(db.all("SELECT * FROM vault_secrets").map((r) => Object.values(r as object).map((v) => (v instanceof Uint8Array ? Buffer.from(v).toString("latin1") : v))));
    expect(raw).not.toContain("gh-pass-1");
    expect(raw).not.toContain("GEZDGNBV");
    expect(raw).not.toContain("drawer");
    expect(vault.revealItem("yigit", s.id)).toEqual({ value: "gh-pass-1", notes: "recovery: in drawer" });
    expect(vault.get("yigit", s.id).usedAt).toBeTruthy();
    expect(vault.totp("yigit", s.id).code).toMatch(/^\d{6}$/);
    expect(() => vault.totp("efe", s.id)).toThrow(/not found/);
    expect(() => vault.revealItem("efe", s.id)).toThrow(/not found/);
  });

  it("changes and removes the key and notes, and refuses a key that isn't one", () => {
    const { vault } = setup();
    const s = vault.create("yigit", { name: "Site", kind: "login", value: "p", notes: "n" });
    expect(() => vault.update("yigit", s.id, { totp: "hello" })).toThrow(/base32|too short/);
    const u = vault.update("yigit", s.id, { totp: "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ", autoFill: true, username: "me" });
    expect(u).toMatchObject({ hasTotp: true, hasNotes: true, autoFill: true, username: "me" });
    const cleared = vault.update("yigit", s.id, { notes: "", totp: "" });
    expect(cleared).toMatchObject({ hasTotp: false, hasNotes: false });
    expect(vault.revealItem("yigit", s.id)).toEqual({ value: "p", notes: null });
    expect(() => vault.totp("yigit", s.id)).toThrow(/not found/);
  });
});
