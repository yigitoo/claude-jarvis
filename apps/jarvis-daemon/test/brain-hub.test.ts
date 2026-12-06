import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BrainHub, moveLegacyBrain } from "../src/brain/brain-hub.js";
import { brainContext } from "../src/brain/context.js";
import { tmpDir } from "./helpers.js";

describe("brain: personal plus team", () => {
  it("moves a brain from before users into the first user's folder, once, without losing a file", () => {
    const t = tmpDir();
    try {
      const dir = join(t.dir, "brain");
      mkdirSync(join(dir, "projects"), { recursive: true });
      mkdirSync(join(dir, ".archive"), { recursive: true });
      writeFileSync(join(dir, "projects", "acme.md"), "---\ntitle: Acme\n---\n# Acme\n");
      writeFileSync(join(dir, ".archive", "old.md"), "# Old\n");
      const hub = new BrainHub(dir);
      expect(existsSync(join(dir, "projects"))).toBe(false);
      expect(readFileSync(join(dir, "users", "yigit", "projects", "acme.md"), "utf8")).toContain("# Acme");
      expect(existsSync(join(dir, "users", "yigit", ".archive", "old.md"))).toBe(true);
      expect(hub.for("yigit").get("projects/acme")?.page.title).toBe("Acme");
      expect(hub.for("efe").get("projects/acme")).toBeNull();
      // Running it again finds nothing left to move.
      expect(moveLegacyBrain(dir)).toBe(0);
      new BrainHub(dir);
      expect(hub.for("yigit").list().map((p) => p.slug)).toEqual(["projects/acme"]);
    } finally {
      t.cleanup();
    }
  });

  it("keeps personal pages apart and shares the team section", () => {
    const t = tmpDir();
    try {
      const hub = new BrainHub(join(t.dir, "brain"));
      const yigit = hub.for("yigit");
      const efe = hub.for("efe");
      yigit.put("me/profile", { body: "# Profile\n\nLikes gruvbox" });
      efe.put("me/profile", { body: "# Profile\n\nLikes nord" });
      const shared = efe.put("team/decisions/auth", { body: "# Auth\n\nPasskeys, see [[me/profile]]" });
      expect(shared.slug).toBe("team/decisions/auth");
      expect(yigit.get("me/profile")?.markdown).toContain("gruvbox");
      expect(efe.get("me/profile")?.markdown).toContain("nord");
      expect(yigit.get("team/decisions/auth")?.markdown).toContain("Passkeys");
      expect(yigit.search("gruvbox").map((p) => p.slug)).toEqual(["me/profile"]);
      expect(efe.search("gruvbox")).toEqual([]);
      expect(efe.search("passkeys").map((p) => p.slug)).toEqual(["team/decisions/auth"]);
      expect(yigit.overview().map((p) => p.slug).sort()).toEqual(["me/profile", "team/decisions/auth"]);
      expect(efe.backlinks("me/profile")).toEqual(["team/decisions/auth"]);
      // yigit can edit the team page too; efe sees the change.
      yigit.put("team/decisions/auth", { body: "# Auth\n\nPasskeys and TOTP" });
      expect(efe.get("team/decisions/auth")?.markdown).toContain("TOTP");
      // A task's context comes from its owner's memory and the team's, never the other user's.
      expect(brainContext(efe, "gruvbox passkeys", { pages: 5, chars: 4000 })).not.toContain("gruvbox");
      expect(hub.count(["yigit", "efe"])).toBe(3);
    } finally {
      t.cleanup();
    }
  });
});
