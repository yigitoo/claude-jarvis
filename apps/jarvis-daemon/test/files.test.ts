import { mkdirSync, readFileSync, statSync, symlinkSync, writeFileSync, chmodSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ProblemSchema, WorkspaceDirSchema, WorkspaceFileContentSchema, WorkspacePathsSchema } from "@superskill/protocol";
import { createContainer } from "../src/daemon/container.js";
import { createApp } from "../src/http/app.js";
import { FakeAdapter, makeWorkspace, tmpDir } from "./helpers.js";

const cleanups: Array<() => void | Promise<void>> = [];
afterEach(async () => {
  for (const c of cleanups.splice(0)) await c();
});

const quick = new FakeAdapter(async function* () {
  yield { kind: "result", ok: true, text: "done" };
});

function setup() {
  const t = tmpDir();
  const container = createContainer({ home: join(t.dir, "home"), adapters: [quick], adminSecret: null });
  const root = makeWorkspace(t.dir, "proj");
  writeFileSync(join(root, "README.md"), "# Proj\n");
  writeFileSync(join(root, "src", "a.ts"), "export const a = 1;\n");
  writeFileSync(join(root, ".env"), "TOKEN=secret\n");
  writeFileSync(join(root, ".env.example"), "TOKEN=\n");
  mkdirSync(join(root, ".git", "hooks"), { recursive: true });
  writeFileSync(join(root, ".git", "config"), "[core]\n");
  mkdirSync(join(root, ".github", "workflows"), { recursive: true });
  writeFileSync(join(root, ".github", "workflows", "ci.yml"), "on: push\n");
  mkdirSync(join(root, "node_modules", "dep"), { recursive: true });
  writeFileSync(join(root, "node_modules", "dep", "index.js"), "x\n");
  // Outside the workspace: what traversal and symlinks would try to reach.
  mkdirSync(join(t.dir, "outside"));
  writeFileSync(join(t.dir, "outside", "secret.txt"), "outside\n");
  const ws = container.config.addWorkspace(root, "Proj");
  const app = createApp(container.deps, { port: () => 7777, publicUrl: () => "https://box.tail.ts.net" });
  const { token } = container.deps.devices.create("Test phone");
  const auth = { Authorization: `Bearer ${token}` };
  cleanups.push(async () => {
    await container.shutdown();
    t.cleanup();
  });
  const base = `/v1/workspaces/${ws.id}`;
  const get = (path: string) => app.request(path, { headers: auth });
  const read = (p: string) => get(`${base}/file?path=${encodeURIComponent(p)}`);
  const put = (body: unknown, headers: Record<string, string> = auth) =>
    app.request(`${base}/file`, { method: "PUT", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return { t, root, ws, base, get, read, put, app };
}

async function expectProblem(res: Response, status: number, code?: string) {
  expect(res.status).toBe(status);
  const p = ProblemSchema.parse(await res.json());
  if (code) expect(p.code).toBe(code);
  return p;
}

describe("workspace files: reading", () => {
  it("needs a device token", async () => {
    const { app, base } = setup();
    await expectProblem(await app.request(`${base}/file?path=README.md`), 401, "unauthorized");
    await expectProblem(await app.request(`${base}/file`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: "{}" }), 401);
  });

  it("lists one folder: folders first, no .git, no secret files", async () => {
    const { get, base } = setup();
    const dir = WorkspaceDirSchema.parse(await (await get(`${base}/tree`)).json());
    const names = dir.entries.map((e) => e.name);
    expect(names).not.toContain(".git");
    expect(names).not.toContain(".env");
    expect(names).toContain(".env.example");
    expect(dir.entries[0]!.type).toBe("dir");
    const src = WorkspaceDirSchema.parse(await (await get(`${base}/tree?path=src`)).json());
    expect(src.entries).toEqual([{ name: "a.ts", path: "src/a.ts", type: "file", size: 20 }]);
  });

  it("quick open lists files, skipping .git, node_modules and secrets", async () => {
    const { get, base } = setup();
    const { paths, truncated } = WorkspacePathsSchema.parse(await (await get(`${base}/paths`)).json());
    expect(truncated).toBe(false);
    expect(paths).toContain("src/a.ts");
    expect(paths).toContain(".github/workflows/ci.yml");
    expect(paths.some((p) => p.startsWith(".git/") || p.startsWith("node_modules/") || p === ".env")).toBe(false);
  });

  it("reads a text file with its hash", async () => {
    const { read } = setup();
    const f = WorkspaceFileContentSchema.parse(await (await read("src/a.ts")).json());
    expect(f).toMatchObject({ path: "src/a.ts", content: "export const a = 1;\n", size: 20 });
    expect(f.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(f.readOnly).toBeUndefined();
  });

  it.each(["../outside/secret.txt", "src/../../outside/secret.txt", "/etc/passwd", "..\\outside\\secret.txt", "C:/Windows/win.ini"])("refuses traversal: %s", async (p) => {
    const { read } = setup();
    await expectProblem(await read(p), 403, "forbidden");
  });

  it("refuses NUL bytes in a path", async () => {
    const { read } = setup();
    await expectProblem(await read("README.md\0.png"), 422);
  });

  it.each([".git/config", ".GIT/config", "src/../.git/config"])("never serves the .git folder: %s", async (p) => {
    const { read, get, base } = setup();
    await expectProblem(await read(p), 403, "forbidden");
    await expectProblem(await get(`${base}/tree?path=.git`), 403);
  });

  it("never serves secret files", async () => {
    const { read, root } = setup();
    await expectProblem(await read(".env"), 403, "forbidden");
    writeFileSync(join(root, "id_ed25519"), "key");
    await expectProblem(await read("id_ed25519"), 403);
    expect((await read(".env.example")).status).toBe(200);
  });

  it("refuses a symlink that leads out of the workspace, and hides it from the tree", async () => {
    const { read, get, base, root, t } = setup();
    symlinkSync(join(t.dir, "outside", "secret.txt"), join(root, "leak.txt"));
    symlinkSync(join(t.dir, "outside"), join(root, "leakdir"));
    await expectProblem(await read("leak.txt"), 403, "forbidden");
    await expectProblem(await read("leakdir/secret.txt"), 403, "forbidden");
    await expectProblem(await get(`${base}/tree?path=leakdir`), 403);
    const names = WorkspaceDirSchema.parse(await (await get(`${base}/tree`)).json()).entries.map((e) => e.name);
    expect(names).not.toContain("leak.txt");
    expect(names).not.toContain("leakdir");
  });

  it("refuses a symlink inside the workspace that points at a secret", async () => {
    const { read, root } = setup();
    symlinkSync(join(root, ".env"), join(root, "innocent.txt"));
    await expectProblem(await read("innocent.txt"), 403);
  });

  it("follows a symlink that stays inside the workspace", async () => {
    const { read, root } = setup();
    symlinkSync(join(root, "src", "a.ts"), join(root, "alias.ts"));
    expect((await read("alias.ts")).status).toBe(200);
  });

  it("refuses binary files and files over 1 MB", async () => {
    const { read, root } = setup();
    writeFileSync(join(root, "img.png"), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 1]));
    await expectProblem(await read("img.png"), 415, "unsupported_media_type");
    writeFileSync(join(root, "latin1.txt"), Buffer.from([0x63, 0x61, 0x66, 0xe9]));
    await expectProblem(await read("latin1.txt"), 415);
    writeFileSync(join(root, "big.txt"), "x".repeat(1024 * 1024 + 1));
    await expectProblem(await read("big.txt"), 413, "payload_too_large");
  });

  it("marks control files read-only", async () => {
    const { read } = setup();
    const f = WorkspaceFileContentSchema.parse(await (await read(".github/workflows/ci.yml")).json());
    expect(f.readOnly).toMatch(/computer/);
  });

  it("404s for an unknown project or file", async () => {
    const { get, read } = setup();
    await expectProblem(await get("/v1/workspaces/nope/file?path=README.md"), 404);
    await expectProblem(await read("missing.ts"), 404);
  });
});

describe("workspace files: saving", () => {
  it("refuses a new file that a symlinked folder would put into a control path", async () => {
    const { root, put } = setup();
    symlinkSync(join(root, ".github", "workflows"), join(root, "wf"));
    const res = await put({ path: "wf/pwn.yml", content: "on: push\n", baseHash: null });
    expect(res.status).toBe(403);
  });

  it("treats agent and CI config as control files", async () => {
    const { root, read } = setup();
    writeFileSync(join(root, ".mcp.json"), "{}");
    const f = WorkspaceFileContentSchema.parse(await (await read(".mcp.json")).json());
    expect(f.readOnly).toMatch(/computer/);
  });

  it("saves with the hash it was opened at, keeping the file mode", async () => {
    const { read, put, root } = setup();
    chmodSync(join(root, "src", "a.ts"), 0o755);
    const f = WorkspaceFileContentSchema.parse(await (await read("src/a.ts")).json());
    const res = await put({ path: "src/a.ts", content: "export const a = 2;\n", baseHash: f.hash });
    expect(res.status).toBe(200);
    const saved = WorkspaceFileContentSchema.parse(await res.json());
    expect(saved.hash).not.toBe(f.hash);
    expect(readFileSync(join(root, "src", "a.ts"), "utf8")).toBe("export const a = 2;\n");
    expect(statSync(join(root, "src", "a.ts")).mode & 0o777).toBe(0o755);
  });

  it("409s when the file changed on disk since it was opened", async () => {
    const { read, put, root } = setup();
    const f = WorkspaceFileContentSchema.parse(await (await read("src/a.ts")).json());
    writeFileSync(join(root, "src", "a.ts"), "changed by an agent\n");
    await expectProblem(await put({ path: "src/a.ts", content: "mine\n", baseHash: f.hash }), 409, "conflict");
    expect(readFileSync(join(root, "src", "a.ts"), "utf8")).toBe("changed by an agent\n");
  });

  it("creates a new file with baseHash null, but never overwrites one that way", async () => {
    const { put, root } = setup();
    expect((await put({ path: "src/new.ts", content: "new\n", baseHash: null })).status).toBe(200);
    expect(readFileSync(join(root, "src", "new.ts"), "utf8")).toBe("new\n");
    await expectProblem(await put({ path: "src/a.ts", content: "x", baseHash: null }), 409);
    await expectProblem(await put({ path: "nofolder/x.ts", content: "x", baseHash: null }), 404);
  });

  it.each(["../outside/x.txt", "/tmp/x.txt", ".git/hooks/pre-commit", ".Git/config", ".env", "keys/server.pem"])("refuses to write %s", async (p) => {
    const { put, t } = setup();
    await expectProblem(await put({ path: p, content: "x", baseHash: null }), 403, "forbidden");
    expect(() => readFileSync(join(t.dir, "outside", "x.txt"))).toThrow();
  });

  it("refuses to write control files (hooks, CI, agent settings)", async () => {
    const { put, read } = setup();
    const f = WorkspaceFileContentSchema.parse(await (await read(".github/workflows/ci.yml")).json());
    await expectProblem(await put({ path: ".github/workflows/ci.yml", content: "on: pull_request\n", baseHash: f.hash }), 403);
    await expectProblem(await put({ path: ".claude/settings.json", content: "{}", baseHash: null }), 403);
  });

  it("refuses to write through a symlink that leads out of the workspace", async () => {
    const { put, root, t } = setup();
    symlinkSync(join(t.dir, "outside", "secret.txt"), join(root, "leak.txt"));
    symlinkSync(join(t.dir, "outside"), join(root, "leakdir"));
    await expectProblem(await put({ path: "leak.txt", content: "pwned", baseHash: "x" }), 403);
    await expectProblem(await put({ path: "leakdir/new.txt", content: "pwned", baseHash: null }), 403);
    expect(readFileSync(join(t.dir, "outside", "secret.txt"), "utf8")).toBe("outside\n");
  });

  it("refuses to write through a dangling symlink", async () => {
    const { put, root, t } = setup();
    symlinkSync(join(t.dir, "outside", "created.txt"), join(root, "dangling.txt"));
    const res = await put({ path: "dangling.txt", content: "x", baseHash: null });
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(() => readFileSync(join(t.dir, "outside", "created.txt"))).toThrow();
  });

  it("refuses binary content and content over 1 MB", async () => {
    const { put } = setup();
    await expectProblem(await put({ path: "src/b.ts", content: "a\0b", baseHash: null }), 415);
    await expectProblem(await put({ path: "src/big.ts", content: "x".repeat(1024 * 1024 + 1), baseHash: null }), 413);
  });

  it("reaches a server project over ssh, and says so when the server can't be reached", async () => {
    const { t } = setup();
    const container = createContainer({ home: join(t.dir, "home2"), adapters: [quick], adminSecret: null });
    cleanups.unshift(() => container.shutdown());
    container.config.update((cfg) => {
      cfg.workspaces.push({ id: "srv", name: "Srv", path: "/srv/app", host: "jarvis-test-unreachable.invalid" } as never);
    });
    const app = createApp(container.deps, { port: () => 7777, publicUrl: () => "https://box.tail.ts.net" });
    const { token } = container.deps.devices.create("p");
    const res = await app.request("/v1/workspaces/srv/file?path=a.ts", { headers: { Authorization: `Bearer ${token}` } });
    await expectProblem(res, 502);
    // The lexical rules still apply before anything goes to the server.
    const secret = await app.request("/v1/workspaces/srv/file?path=.env", { headers: { Authorization: `Bearer ${token}` } });
    await expectProblem(secret, 403);
  });
});
