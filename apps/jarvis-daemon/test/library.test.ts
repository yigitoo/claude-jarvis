import { existsSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { HubItemSchema, LibraryFileSchema, LibraryFolderSchema, LibraryListingSchema, TaskSchema } from "@superskill/protocol";
import { createContainer, type Container } from "../src/daemon/container.js";
import { createApp } from "../src/http/app.js";
import { LibraryService } from "../src/library/library-service.js";
import { EventBus } from "../src/events/bus.js";
import { JarvisDb } from "../src/db/database.js";
import { FakeAdapter, body, makeWorkspace, tmpDir } from "./helpers.js";

const cleanups: Array<() => void | Promise<void>> = [];
afterEach(async () => {
  for (const c of cleanups.splice(0)) await c();
});

const quick = new FakeAdapter(async function* () {
  yield { kind: "result", ok: true, text: "done" };
});

function setup() {
  const t = tmpDir();
  const home = join(t.dir, "home");
  const container: Container = createContainer({ home, adapters: [quick], adminSecret: null, startSchedules: false });
  const ws = container.config.addWorkspace(makeWorkspace(t.dir, "proj"), "Proj");
  const app = createApp(container.deps, { port: () => 7777, publicUrl: () => "https://hub.tail.ts.net" });
  const as = (user: string) => {
    const { token } = container.deps.devices.create(`${user}'s phone`, user);
    const call = (method: string, path: string, payload?: unknown) =>
      app.request(path, { method, headers: { Authorization: `Bearer ${token}`, ...(payload === undefined ? {} : { "Content-Type": "application/json" }) }, body: payload === undefined ? undefined : JSON.stringify(payload) });
    return { call };
  };
  cleanups.push(async () => {
    await container.shutdown();
    t.cleanup();
  });
  return { container, ws, home, yigit: as("yigit"), efe: as("efe") };
}

const settle = () => new Promise((r) => setTimeout(r, 40));
const b64 = (s: string | Buffer) => Buffer.from(s).toString("base64");
// The smallest PNG there is (1x1), so an image looks like one.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

describe("the Library", () => {
  it("keeps each user's files to themselves: another user's id answers 404", async () => {
    const { yigit, efe, home } = setup();
    const f = await body(yigit.call("POST", "/v1/library", { name: "../../plan.md", data: b64("# plan") }), LibraryFileSchema);
    expect(f).toMatchObject({ name: "plan.md", mediaType: "text/markdown", size: 6, source: "upload", folderId: null, favorite: false });
    expect(existsSync(join(home, "library", "yigit", f.id))).toBe(true);
    // Mine: listed and readable.
    const mine = await body(yigit.call("GET", "/v1/library"), LibraryListingSchema);
    expect(mine.files.map((x) => x.id)).toEqual([f.id]);
    expect(mine.usedBytes).toBe(6);
    const raw = await yigit.call("GET", `/v1/library/${f.id}/raw`);
    expect(raw.headers.get("content-security-policy")).toBe("sandbox");
    expect(await raw.text()).toBe("# plan");
    // Not efe's: invisible and untouchable.
    expect((await body(efe.call("GET", "/v1/library"), LibraryListingSchema)).files).toEqual([]);
    for (const [method, path, payload] of [
      ["GET", `/v1/library/${f.id}`],
      ["GET", `/v1/library/${f.id}/raw`],
      ["PATCH", `/v1/library/${f.id}`, { name: "mine.md" }],
      ["DELETE", `/v1/library/${f.id}`],
    ] as const) {
      expect((await efe.call(method, path, payload)).status, `${method} ${path}`).toBe(404);
    }
    // Nor can efe put it on the Hub.
    expect((await efe.call("POST", "/v1/hub", { kind: "library", id: f.id })).status).toBe(404);
    expect((await body(yigit.call("GET", `/v1/library/${f.id}`), LibraryFileSchema)).name).toBe("plan.md");
  });

  it("refuses a file over the size cap and past the user's quota", async () => {
    const { yigit } = setup();
    const big = Buffer.alloc(25 * 1024 * 1024 + 1).toString("base64");
    const res = await yigit.call("POST", "/v1/library", { name: "big.bin", data: big });
    expect([413, 422]).toContain(res.status);

    const t = tmpDir();
    cleanups.push(t.cleanup);
    const db = new JarvisDb(":memory:");
    const lib = new LibraryService({ db, dir: t.dir, bus: new EventBus(), maxFileBytes: 10, maxUserBytes: 15 });
    expect(() => lib.upload({ name: "a.txt", data: b64("12345678901") }, "yigit")).toThrow(/up to/);
    lib.upload({ name: "a.txt", data: b64("1234567890") }, "yigit");
    expect(() => lib.upload({ name: "b.txt", data: b64("123456") }, "yigit")).toThrow(/full/);
    // Someone else's quota is their own.
    expect(lib.upload({ name: "b.txt", data: b64("123456") }, "efe").size).toBe(6);
    db.close();
  });

  it("moves files between folders; deleting a folder keeps its files", async () => {
    const { yigit, efe } = setup();
    const folder = await body(yigit.call("POST", "/v1/library/folders", { name: "Receipts" }), LibraryFolderSchema);
    const f = await body(yigit.call("POST", "/v1/library", { name: "a.txt", data: b64("a"), folderId: folder.id }), LibraryFileSchema);
    expect(f.folderId).toBe(folder.id);
    // efe can't see, rename or use the folder.
    expect((await efe.call("PATCH", `/v1/library/folders/${folder.id}`, { name: "x" })).status).toBe(404);
    expect((await efe.call("POST", "/v1/library", { name: "b.txt", data: b64("b"), folderId: folder.id })).status).toBe(404);
    const other = await body(yigit.call("POST", "/v1/library/folders", { name: "Other" }), LibraryFolderSchema);
    const moved = await body(yigit.call("PATCH", `/v1/library/${f.id}`, { folderId: other.id, favorite: true, name: "renamed.txt" }), LibraryFileSchema);
    expect(moved).toMatchObject({ folderId: other.id, favorite: true, name: "renamed.txt" });
    const top = await body(yigit.call("PATCH", `/v1/library/${f.id}`, { folderId: null }), LibraryFileSchema);
    expect(top.folderId).toBeNull();
    await body(yigit.call("PATCH", `/v1/library/${f.id}`, { folderId: other.id }), LibraryFileSchema);
    expect((await yigit.call("DELETE", `/v1/library/folders/${other.id}`)).status).toBe(204);
    const after = await body(yigit.call("GET", "/v1/library"), LibraryListingSchema);
    expect(after.folders.map((x) => x.name)).toEqual(["Receipts"]);
    expect(after.files[0]).toMatchObject({ id: f.id, folderId: null });
    // Moving into a folder that isn't there (or isn't yours) is a 404.
    expect((await yigit.call("PATCH", `/v1/library/${f.id}`, { folderId: "lfd_nope" })).status).toBe(404);
  });

  it("keeps images attached in a chat, linked to it, once", async () => {
    const { yigit, efe, ws, container } = setup();
    const before = container.deps.bus.since(0).events.length;
    const attachments = [{ kind: "image", mediaType: "image/png", dataBase64: b64(PNG), caption: "camera snapshot" }];
    const task = await body(yigit.call("POST", "/v1/tasks", { workspaceId: ws.id, prompt: "what is this?", attachments }), TaskSchema);
    const lib = await body(yigit.call("GET", "/v1/library"), LibraryListingSchema);
    expect(lib.files).toHaveLength(1);
    expect(lib.files[0]).toMatchObject({ source: "chat", taskId: task.id, mediaType: "image/png" });
    expect(lib.files[0]!.name).toMatch(/^camera snapshot \d{4}-\d{2}-\d{2}\.png$/);
    // The same picture again is not stored twice.
    await settle();
    await body(yigit.call("POST", "/v1/tasks", { workspaceId: ws.id, prompt: "and now?", attachments }), TaskSchema);
    expect((await body(yigit.call("GET", "/v1/library"), LibraryListingSchema)).files).toHaveLength(1);
    // Only yigit's devices hear about it, on an existing resource.
    const changed = container.deps.bus.since(0).events.slice(before).find((e) => e.type === "changed" && e.resource === "artifacts" && e.id === "library");
    expect(changed).toBeDefined();
    expect(container.deps.canSee("yigit", changed!)).toBe(true);
    expect(container.deps.canSee("efe", changed!)).toBe(false);
    expect((await body(efe.call("GET", "/v1/library"), LibraryListingSchema)).files).toEqual([]);
  });

  it("gives library files to a chat as context: images to look at, text to read", async () => {
    const { yigit, efe, ws } = setup();
    const img = await body(yigit.call("POST", "/v1/library", { name: "screen.png", data: b64(PNG) }), LibraryFileSchema);
    const doc = await body(yigit.call("POST", "/v1/library", { name: "notes.txt", data: b64("remember the milk") }), LibraryFileSchema);
    const pdf = await body(yigit.call("POST", "/v1/library", { name: "deck.pdf", data: b64("%PDF-1.4 \u0000binary") }), LibraryFileSchema);
    // efe can't use yigit's files.
    expect((await efe.call("POST", "/v1/tasks", { workspaceId: ws.id, prompt: "read it", libraryFileIds: [doc.id] })).status).toBe(404);
    const runs = quick.inputs.length;
    const task = await body(yigit.call("POST", "/v1/tasks", { workspaceId: ws.id, prompt: "summarize", libraryFileIds: [img.id, doc.id, pdf.id] }), TaskSchema);
    expect(task.prompt).toBe("summarize");
    await settle();
    const input = quick.inputs[runs]!;
    expect(input.attachments).toHaveLength(1);
    expect(input.attachments[0]).toMatchObject({ mediaType: "image/png", caption: "screen.png" });
    expect(input.prompt).toContain("remember the milk");
    expect(input.prompt).toMatch(/deck\.pdf \(application\/pdf, \d+ bytes\): on the hub at .*library/);
    expect(input.prompt.endsWith("summarize")).toBe(true);
    // A library image isn't saved back as a new chat image; and the files are marked used.
    const lib = await body(yigit.call("GET", "/v1/library"), LibraryListingSchema);
    expect(lib.files).toHaveLength(3);
    expect(lib.files.every((f) => f.usedAt !== null)).toBe(true);
  });

  it("shares a library file to the Hub as a copy", async () => {
    const { yigit, efe } = setup();
    const f = await body(yigit.call("POST", "/v1/library", { name: "plan.md", data: b64("ship it") }), LibraryFileSchema);
    const item = await body(yigit.call("POST", "/v1/hub", { kind: "library", id: f.id }), HubItemSchema);
    expect(item).toMatchObject({ kind: "file", title: "plan.md", size: 7, by: "yigit" });
    expect(await (await efe.call("GET", `/v1/hub/${item.id}/raw`)).text()).toBe("ship it");
    // Deleting it from the Library leaves the Hub's copy.
    expect((await yigit.call("DELETE", `/v1/library/${f.id}`)).status).toBe(204);
    expect((await efe.call("GET", `/v1/hub/${item.id}/raw`)).status).toBe(200);
  });

  it("serves a thumbnail only when the app sent one", async () => {
    const { yigit } = setup();
    const withThumb = await body(yigit.call("POST", "/v1/library", { name: "big.png", data: b64(PNG), thumbnail: b64(PNG) }), LibraryFileSchema);
    const without = await body(yigit.call("POST", "/v1/library", { name: "other.png", data: b64(Buffer.concat([PNG, Buffer.from([0])])) }), LibraryFileSchema);
    expect(withThumb.hasThumb).toBe(true);
    expect((await yigit.call("GET", `/v1/library/${withThumb.id}/thumb`)).status).toBe(200);
    expect(without.hasThumb).toBe(false);
    expect((await yigit.call("GET", `/v1/library/${without.id}/thumb`)).status).toBe(404);
  });
});
