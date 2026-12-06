import { mkdtempSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { cloneOnServer, newProjectHere, newProjectOnServer } from "../src/remote/projects.js";

const ok = (stdout: string) => ({ code: 0, stdout, stderr: "", timedOut: false, signal: null });

describe("projects on a server", () => {
  it("clones into ~/.jarvis/repos over ssh without a prompt and returns the folder", async () => {
    const calls: string[][] = [];
    const path = await cloneOnServer("axion-prod", "yigitoo/ytu", async (cmd, args) => {
      calls.push([cmd, ...args]);
      return ok("cloning\n__jarvis_path__:/home/yigit/.jarvis/repos/yigitoo/ytu\n");
    });
    expect(path).toBe("/home/yigit/.jarvis/repos/yigitoo/ytu");
    const [cmd, ...args] = calls[0]!;
    expect(cmd).toBe("ssh");
    expect(args).toContain("BatchMode=yes");
    expect(args.at(-2)).toBe("axion-prod");
    expect(args.at(-1)).toContain("gh repo clone");
    expect(args.at(-1)).toContain(".jarvis/repos/yigitoo/ytu");
  });

  it("says why a clone failed", async () => {
    await expect(cloneOnServer("h", "a/b", async () => ({ code: 1, stdout: "", stderr: "fatal: repository not found", timedOut: false, signal: null }))).rejects.toThrow("repository not found");
  });

  it("makes a new project folder with git on the server", async () => {
    let script = "";
    const path = await newProjectOnServer("h", "demo", async (_c, args) => {
      script = args.at(-1)!;
      return ok("__jarvis_path__:/home/u/.jarvis/projects/demo");
    });
    expect(path).toBe("/home/u/.jarvis/projects/demo");
    expect(script).toContain("git init");
    expect(script).toContain("already exists");
  });

  it("makes a new project here and refuses one that exists", async () => {
    const home = mkdtempSync(join(tmpdir(), "jv-proj-"));
    const runs: string[][] = [];
    const dest = await newProjectHere(home, "demo", async (c, a) => (runs.push([c, ...a]), ok("")));
    expect(dest).toBe(join(home, "projects", "demo"));
    expect(existsSync(dest)).toBe(true);
    expect(runs[0]).toEqual(["git", "-C", dest, "init", "-q"]);
    await expect(newProjectHere(home, "demo", async () => ok(""))).rejects.toThrow("already exists");
  });
});
