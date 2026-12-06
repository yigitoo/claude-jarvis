import { chmodSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { findOnPath } from "../src/util/which.js";
import { tmpDir } from "./helpers.js";

describe("findOnPath", () => {
  it("looks in PATH first, then in the extra install folders", () => {
    const t = tmpDir();
    try {
      const own = join(t.dir, "own", "bin");
      mkdirSync(own, { recursive: true });
      const bin = join(own, "toolx");
      writeFileSync(bin, "#!/bin/sh\n");
      chmodSync(bin, 0o755);
      expect(findOnPath("toolx", { PATH: "/usr/bin" })).toBeNull();
      expect(findOnPath("toolx", { PATH: "/usr/bin" }, [own])).toBe(bin);
    } finally {
      t.cleanup();
    }
  });
});
