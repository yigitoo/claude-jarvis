import { mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { RemoteWorkspaceFs } from "../src/projects/remote-fs.js";
import { runProcess } from "../src/speech/process.js";

/** Runs the command ssh would run on the server, here, with the same stdin. */
const local = (_cmd: string, args: readonly string[], o: { timeoutMs: number; input?: string }) => runProcess("sh", ["-c", args.at(-1)!], o);

function project() {
  const root = mkdtempSync(join(tmpdir(), "jv-rfs-"));
  mkdirSync(join(root, "src"));
  mkdirSync(join(root, ".github", "workflows"), { recursive: true });
  writeFileSync(join(root, "src", "a.ts"), "export const a = 1;\n");
  writeFileSync(join(root, ".env"), "SECRET=1");
  writeFileSync(join(root, ".github", "workflows", "ci.yml"), "on: push");
  writeFileSync(join(root, "doc.pdf"), Buffer.from([0x25, 0x50, 0x44, 0x46, 0, 1, 2]));
  const outside = mkdtempSync(join(tmpdir(), "jv-out-"));
  writeFileSync(join(outside, "x.txt"), "outside");
  symlinkSync(join(outside, "x.txt"), join(root, "escape.txt"));
  return { root, fs: new RemoteWorkspaceFs("server", root, local) };
}

describe("server project files", () => {
  it("lists folders first and leaves secrets and links out of the project out", async () => {
    const { fs } = project();
    const dir = await fs.list("");
    expect(dir.entries.map((e) => e.name)).toEqual([".github", "src", "doc.pdf"]);
    expect((await fs.paths()).paths.sort()).toEqual([".github/workflows/ci.yml", "doc.pdf", "src/a.ts"]);
  });

  it("reads text, gives bytes to the viewer and refuses what it must", async () => {
    const { fs } = project();
    const f = await fs.read("src/a.ts");
    expect(f.content).toBe("export const a = 1;\n");
    expect(f.readOnly).toBeUndefined();
    expect((await fs.read(".github/workflows/ci.yml")).readOnly).toMatch(/controls what may run/);
    expect([...(await fs.raw("doc.pdf")).bytes]).toEqual([0x25, 0x50, 0x44, 0x46, 0, 1, 2]);
    await expect(fs.read("doc.pdf")).rejects.toMatchObject({ status: 415 });
    await expect(fs.read(".env")).rejects.toMatchObject({ status: 403 });
    await expect(fs.read("../x")).rejects.toMatchObject({ status: 403 });
    await expect(fs.read("escape.txt")).rejects.toMatchObject({ status: 403 });
    await expect(fs.read("nope.ts")).rejects.toMatchObject({ status: 404 });
  });

  it("saves only over the version you opened, and new files only when new", async () => {
    const { root, fs } = project();
    const f = await fs.read("src/a.ts");
    const saved = await fs.write("src/a.ts", "export const a = 2;\n", f.hash);
    expect(readFileSync(join(root, "src", "a.ts"), "utf8")).toBe("export const a = 2;\n");
    await expect(fs.write("src/a.ts", "x", f.hash)).rejects.toMatchObject({ status: 409 });
    await expect(fs.write("src/a.ts", "x", null)).rejects.toMatchObject({ status: 409 });
    expect(saved.hash).not.toBe(f.hash);
    await fs.write("src/b.ts", "new", null);
    expect(readFileSync(join(root, "src", "b.ts"), "utf8")).toBe("new");
    await expect(fs.write(".github/workflows/ci.yml", "x", null)).rejects.toMatchObject({ status: 403 });
    await expect(fs.write("escape.txt", "x", null)).rejects.toMatchObject({ status: 403 });
  });
});
