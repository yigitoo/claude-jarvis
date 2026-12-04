import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { copy, SKILL_GROUPS } from "../src/copy";
import { DECK, END, START, table } from "../scripts/deck";

const ROOT = join(import.meta.dir, "../../..");

describe("copy deck", () => {
  test("copy-deck.md lists exactly the keys and texts in src/copy.ts", () => {
    const deck = readFileSync(DECK, "utf8");
    const body = deck.slice(deck.indexOf(START) + START.length, deck.indexOf(END)).trim();
    expect(body).toBe(table());
  });

  test("no banned hype words or exclamation marks in shipped copy", () => {
    const banned = /\b(unlock|elevate|seamless|revolutioni[sz]e|supercharge|empower|streamline|effortless|next-gen|cutting-edge|best-in-class|game-changer|harness|leverage|unleash|skyrocket|delve)\b/i;
    for (const [key, text] of Object.entries(copy)) {
      expect({ key, hit: banned.test(text) || text.includes("!") }).toEqual({ key, hit: false });
    }
  });

  test("facts the brief pins down stay true in the copy", () => {
    const all = Object.values(copy).join("\n");
    expect(all).toContain("No release is tagged yet");
    expect(all).toContain("Denied after 10 minutes");
    expect(all).toMatch(/Windows is experimental/);
    expect(all).not.toMatch(/funnel` ?is|use `?tailscale funnel/i);
    // Kokoro has no Turkish voice: any sentence naming both must say so.
    for (const m of all.matchAll(/[^.]*Kokoro[^.]*Turkish[^.]*/g)) expect(m[0]).toContain("no Turkish");
    expect(all).toContain("Binds `127.0.0.1`");
    expect(all).toContain("Deny is the default, Allow needs a hold");
    expect(all).toMatch(/whisper\.cpp, Turkish included/);
    expect(all).toMatch(/Parakeet is an optional English engine/);
    expect(all).toMatch(/Kokoro on Apple-silicon Macs, which has no Turkish voice/);
  });
});

describe("skills index", () => {
  test("lists every skill folder in skills/ exactly once (47)", () => {
    const folders = readdirSync(join(ROOT, "skills"), { withFileTypes: true })
      .filter((d) => d.isDirectory() && existsSync(join(ROOT, "skills", d.name, "SKILL.md")))
      .map((d) => d.name)
      .sort();
    const listed = SKILL_GROUPS.flatMap((g) => g.skills).sort();
    expect(listed).toEqual(folders);
    expect(listed.length).toBe(47);
  });
});

describe("static files", () => {
  test("installers the build copies exist in site/", () => {
    expect(existsSync(join(ROOT, "site/install.sh"))).toBe(true);
    expect(existsSync(join(ROOT, "site/install.ps1"))).toBe(true);
  });

  test("every screenshot the viewer uses exists in both schemes", () => {
    for (const id of ["approvals", "reports", "voice", "brain", "gestures"])
      for (const scheme of ["dark", "light"]) expect(existsSync(join(import.meta.dir, `../public/shots/${id}-${scheme}.webp`))).toBe(true);
  });

  test("CNAME is the production domain", () => {
    expect(readFileSync(join(import.meta.dir, "../public/CNAME"), "utf8").trim()).toBe("jarvis.yigito.com");
  });
});
