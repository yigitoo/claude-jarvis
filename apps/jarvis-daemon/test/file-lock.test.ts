import { existsSync, mkdirSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { withFileLock } from "../src/util/fs.js";
import { tmpDir } from "./helpers.js";

describe("withFileLock", () => {
  it("holds the lock while running and releases it after, even on a throw", () => {
    const t = tmpDir();
    try {
      const p = join(t.dir, "a.json");
      expect(withFileLock(p, () => existsSync(`${p}.lock`))).toBe(true);
      expect(existsSync(`${p}.lock`)).toBe(false);
      expect(() => withFileLock(p, () => { throw new Error("boom"); })).toThrow("boom");
      expect(existsSync(`${p}.lock`)).toBe(false);
    } finally {
      t.cleanup();
    }
  });

  it("waits out a held lock, then gives up; takes over a stale one", () => {
    const t = tmpDir();
    try {
      const p = join(t.dir, "b.json");
      mkdirSync(`${p}.lock`);
      writeFileSync(`${p}.lock/owner`, `${process.pid}:held`);
      expect(() => withFileLock(p, () => 1, { waitMs: 30 })).toThrow(/Timed out/);
      const old = new Date(Date.now() - 60_000);
      utimesSync(`${p}.lock`, old, old);
      expect(withFileLock(p, () => 2, { waitMs: 30 })).toBe(2);
    } finally {
      t.cleanup();
    }
  });

  it("takes over at once a lock whose process is gone, and leaves no stray directory", () => {
    const t = tmpDir();
    try {
      const p = join(t.dir, "c.json");
      mkdirSync(`${p}.lock`);
      writeFileSync(`${p}.lock/owner`, "999999:gone");
      expect(withFileLock(p, () => 3, { waitMs: 30 })).toBe(3);
      expect(existsSync(`${p}.lock`)).toBe(false);
    } finally {
      t.cleanup();
    }
  });
});
