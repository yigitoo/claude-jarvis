import { describe, expect, it } from "vitest";
import { ALL_COMMANDS, completionScript, findCommand, renderCommandHelp, renderHelp, suggest } from "../src/cli/help.js";
import { main } from "../src/cli/main.js";

const PLAIN = { color: false, unicode: true };

function capture() {
  const out: string[] = [];
  const err: string[] = [];
  return { io: { out: (l = "") => out.push(l), err: (l: string) => err.push(l), stdin: async () => "" }, out, err };
}

describe("jarvis help", () => {
  it("lists every command once, grouped", () => {
    const text = renderHelp(PLAIN);
    for (const c of ALL_COMMANDS) expect(text).toContain(`  ${c.name}`);
    expect(text).toContain("Get started");
    expect(text).not.toContain("\u001b[");
  });

  it("draws the mark and the service line only when asked", () => {
    const text = renderHelp(PLAIN, { logo: true, service: { running: true, url: "http://127.0.0.1:7777" } });
    expect(text).toContain("●");
    expect(text).toContain("running on 127.0.0.1:7777");
    expect(renderHelp(PLAIN, { service: { running: false } })).toContain("service not running");
  });

  it("has per-command help with examples", () => {
    const text = renderCommandHelp(PLAIN, findCommand("workspace")!);
    expect(text).toContain("jarvis workspace");
    expect(text).toContain("Examples");
  });

  it("suggests the nearest command", () => {
    expect(suggest("sertup")).toBe("setup");
    expect(suggest("zzzzzz")).toBeNull();
  });

  it("prints completion scripts for zsh and bash only", () => {
    expect(completionScript("zsh")).toContain("compdef _jarvis jarvis");
    expect(completionScript("bash")).toContain("complete -F _jarvis jarvis");
    expect(completionScript("fish")).toBeNull();
  });

  it("routes help, -h and typos through main", async () => {
    const a = capture();
    expect(await main(["pair", "-h"], a.io)).toBe(0);
    expect(a.out.join("\n")).toContain("expires after 5 minutes");
    const b = capture();
    expect(await main(["sertup"], b.io)).toBe(2);
    expect(b.err.join("\n")).toContain("jarvis setup");
    const c = capture();
    expect(await main(["help", "brain"], c.io)).toBe(0);
    expect(c.out.join("\n")).toContain("backlinks");
  });
});
