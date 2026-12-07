import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { HubActivitySchema, HubItemDetailSchema, HubItemSchema, TaskSchema } from "@superskill/protocol";
import { createContainer, type Container } from "../src/daemon/container.js";
import { createApp } from "../src/http/app.js";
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
  const container: Container = createContainer({ home: join(t.dir, "home"), adapters: [quick], adminSecret: null, startSchedules: false });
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
  return { container, ws, yigit: as("yigit"), efe: as("efe") };
}

const settle = () => new Promise((r) => setTimeout(r, 30));
const b64 = (s: string) => Buffer.from(s).toString("base64");

describe("the Hub", () => {
  it("shares a file with everyone; only the sharer can take it off", async () => {
    const { container, yigit, efe } = setup();
    const before = container.deps.bus.since(0).events.length;
    const item = await body(yigit.call("POST", "/v1/hub", { kind: "file", name: "../../notes.txt", data: b64("hello") }), HubItemSchema);
    expect(item).toMatchObject({ kind: "file", title: "notes.txt", by: "yigit", size: 5 });
    // efe sees it, reads it, and was told.
    expect((await body(efe.call("GET", "/v1/hub"), HubItemSchema.array())).map((x) => x.id)).toEqual([item.id]);
    const raw = await efe.call("GET", `/v1/hub/${item.id}/raw`);
    expect(raw.status).toBe(200);
    expect(raw.headers.get("content-security-policy")).toBe("sandbox");
    expect(await raw.text()).toBe("hello");
    const shared = container.deps.bus.since(0).events.slice(before).find((e) => e.type === "shared");
    expect(shared).toBeDefined();
    expect(container.deps.canSee("efe", shared!)).toBe(true);
    expect(container.deps.canSee("yigit", shared!)).toBe(false);
    // Not efe's to remove: 404, and it stays.
    expect((await efe.call("DELETE", `/v1/hub/${item.id}`)).status).toBe(404);
    expect((await yigit.call("DELETE", `/v1/hub/${item.id}`)).status).toBe(204);
    expect(await body(efe.call("GET", "/v1/hub"), HubItemSchema.array())).toEqual([]);
    expect((await efe.call("GET", `/v1/hub/${item.id}/raw`)).status).toBe(404);
    // The feed tells the story.
    const feed = await body(efe.call("GET", "/v1/hub/activity"), HubActivitySchema.array());
    expect(feed.map((a) => a.text)).toEqual(["took notes.txt off the Hub", "shared a file: notes.txt"]);
  });

  it("refuses a file over 10 MB", async () => {
    const { yigit } = setup();
    const big = Buffer.alloc(10 * 1024 * 1024 + 1).toString("base64");
    const res = await yigit.call("POST", "/v1/hub", { kind: "file", name: "big.bin", data: big });
    expect([413, 422]).toContain(res.status);
  });

  it("shares one memory page, not the rest, and drops it when the page is deleted", async () => {
    const { container, yigit, efe } = setup();
    const me = container.deps.brain.for("yigit");
    me.put("notes/plan", { title: "Plan", body: "ship friday" });
    me.put("notes/private", { title: "Private", body: "secret" });
    const item = await body(yigit.call("POST", "/v1/hub", { kind: "doc", slug: "notes/plan" }), HubItemSchema);
    // Sharing twice gives the same item.
    expect((await body(yigit.call("POST", "/v1/hub", { kind: "doc", slug: "notes/plan" }), HubItemSchema)).id).toBe(item.id);
    const detail = await body(efe.call("GET", `/v1/hub/${item.id}`), HubItemDetailSchema);
    expect(detail.markdown).toContain("ship friday");
    // efe still can't read yigit's memory directly.
    expect((await efe.call("GET", `/v1/brain/pages/${encodeURIComponent("notes/private")}`)).status).toBe(404);
    // Nor share a page that isn't theirs.
    expect((await efe.call("POST", "/v1/hub", { kind: "doc", slug: "notes/private" })).status).toBe(404);
    expect((await yigit.call("DELETE", `/v1/brain/pages/${encodeURIComponent("notes/plan")}`)).status).toBe(200);
    expect(await body(efe.call("GET", "/v1/hub"), HubItemSchema.array())).toEqual([]);
  });

  it("shares an artifact from your chat, which efe can open but not share himself", async () => {
    const { container, ws, yigit, efe } = setup();
    const task = await body(yigit.call("POST", "/v1/tasks", { workspaceId: ws.id, prompt: "chart", mode: "plan" }), TaskSchema);
    await settle();
    const a = container.deps.artifacts.show({ title: "Sales", kind: "markdown", content: "# up", taskId: task.id, workspaceId: ws.id });
    expect((await efe.call("POST", "/v1/hub", { kind: "artifact", id: a.id })).status).toBe(404);
    const item = await body(yigit.call("POST", "/v1/hub", { kind: "artifact", id: a.id }), HubItemSchema);
    expect(item.artifactKind).toBe("markdown");
    const detail = await body(efe.call("GET", `/v1/hub/${item.id}`), HubItemDetailSchema);
    expect(detail.artifact?.artifact.title).toBe("Sales");
    // efe's own artifact list stays empty: the Hub opened only this one.
    expect(await (await efe.call("GET", "/v1/artifacts")).json()).toEqual([]);
    expect((await yigit.call("DELETE", `/v1/artifacts/${a.id}`)).status).toBeLessThan(300);
    expect(await body(efe.call("GET", "/v1/hub"), HubItemSchema.array())).toEqual([]);
  });

  it("notes team memory saves and project sharing in the feed", async () => {
    const { container, ws, yigit, efe } = setup();
    expect((await yigit.call("PUT", `/v1/workspaces/${ws.id}/members`, { members: ["yigit", "efe"] })).status).toBe(200);
    container.deps.brain.for("yigit").put("team/decisions/db", { title: "DB choice", body: "SQLite" });
    const feed = (await body(efe.call("GET", "/v1/hub/activity"), HubActivitySchema.array())).map((a) => a.text);
    expect(feed).toContain("saved to shared memory: DB choice");
    expect(feed.some((t) => t.startsWith("shared the project"))).toBe(true);
  });
});

describe("daemon logs", () => {
  it("serves the recent lines to a paired device only", async () => {
    const { container, yigit } = setup();
    container.deps.logs.push("info", "hello from the daemon");
    const lines = (await (await yigit.call("GET", "/v1/system/logs?limit=5")).json()) as Array<{ text: string }>;
    expect(lines.at(-1)?.text).toBe("hello from the daemon");
  });
});

describe("profile pictures", () => {
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32, 1)]);
  it("sets your own picture, shows it to everyone, and refuses what isn't a picture", async () => {
    const { yigit, efe } = setup();
    const me = (await (await yigit.call("PUT", "/v1/me/avatar", { data: png.toString("base64") })).json()) as { user: { avatarAt?: string } };
    expect(me.user.avatarAt).toBeTruthy();
    // efe sees that yigit has one and can load it.
    const efeMe = (await (await efe.call("GET", "/v1/me")).json()) as { user: { avatarAt?: string }; users: Array<{ id: string; avatarAt?: string }> };
    expect(efeMe.user.avatarAt).toBeUndefined();
    expect(efeMe.users.find((u) => u.id === "yigit")?.avatarAt).toBeTruthy();
    const pic = await efe.call("GET", "/v1/users/yigit/avatar");
    expect(pic.headers.get("content-type")).toBe("image/png");
    expect(Buffer.from(await pic.arrayBuffer()).equals(png)).toBe(true);
    expect((await efe.call("GET", "/v1/users/efe/avatar")).status).toBe(404);
    // An HTML page dressed as a picture is refused.
    expect((await efe.call("PUT", "/v1/me/avatar", { data: Buffer.from("<script>alert(1)</script>").toString("base64") })).status).toBe(422);
    expect((await yigit.call("DELETE", "/v1/me/avatar")).status).toBe(200);
    expect((await efe.call("GET", "/v1/users/yigit/avatar")).status).toBe(404);
  });
});

describe("preferences", () => {
  it("keeps each user's own preferences for all their devices, and refuses too much", async () => {
    const { yigit, efe } = setup();
    expect(await (await yigit.call("GET", "/v1/me/prefs")).json()).toEqual({ prefs: {}, updatedAt: null });
    const saved = (await (await yigit.call("PUT", "/v1/me/prefs", { prefs: { theme: "dark", chatSize: 110 } })).json()) as { prefs: Record<string, unknown>; updatedAt: string };
    expect(saved.prefs).toEqual({ theme: "dark", chatSize: 110 });
    expect(saved.updatedAt).toBeTruthy();
    expect(((await (await yigit.call("GET", "/v1/me/prefs")).json()) as { prefs: unknown }).prefs).toEqual({ theme: "dark", chatSize: 110 });
    // Efe's are his own.
    expect(((await (await efe.call("GET", "/v1/me/prefs")).json()) as { prefs: unknown }).prefs).toEqual({});
    expect((await yigit.call("PUT", "/v1/me/prefs", { prefs: { big: "x".repeat(17 * 1024) } })).status).toBe(413);
    expect((await yigit.call("PUT", "/v1/me/prefs", { theme: "dark" })).status).toBe(422);
  });
});

describe("profile", () => {
  it("renames you, shows the new name to everyone, and refuses a blank one", async () => {
    const { yigit, efe } = setup();
    const me = (await (await yigit.call("PATCH", "/v1/me", { name: "  Yiğit G.  " })).json()) as { user: { name: string } };
    expect(me.user.name).toBe("Yiğit G.");
    const efeMe = (await (await efe.call("GET", "/v1/me")).json()) as { users: Array<{ id: string; name: string }> };
    expect(efeMe.users.find((u) => u.id === "yigit")?.name).toBe("Yiğit G.");
    expect((await yigit.call("PATCH", "/v1/me", { name: "   " })).status).toBe(422);
    expect((await yigit.call("PATCH", "/v1/me", { name: "x", id: "efe" })).status).toBe(422);
  });
});

describe("profile", () => {
  it("renames you, shows the new name to everyone, and refuses a blank one", async () => {
    const { yigit, efe } = setup();
    const me = (await (await yigit.call("PATCH", "/v1/me", { name: "  Yiğit G.  " })).json()) as { user: { name: string } };
    expect(me.user.name).toBe("Yiğit G.");
    const efeMe = (await (await efe.call("GET", "/v1/me")).json()) as { users: Array<{ id: string; name: string }> };
    expect(efeMe.users.find((u) => u.id === "yigit")?.name).toBe("Yiğit G.");
    expect((await yigit.call("PATCH", "/v1/me", { name: "   " })).status).toBe(422);
    expect((await yigit.call("PATCH", "/v1/me", { name: "x", id: "efe" })).status).toBe(422);
  });
});
