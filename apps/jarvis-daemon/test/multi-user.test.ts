import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ArtifactSchema, WorkspaceSchema, DeviceSchema, MeSchema, PairResponseSchema, TaskPageSchema, TaskSchema, DevicePairCodeSchema } from "@superskill/protocol";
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

/** One hub, two people: yigit's phone and efe's phone. */
function setup() {
  const t = tmpDir();
  const container: Container = createContainer({ home: join(t.dir, "home"), adapters: [quick], adminSecret: null, startSchedules: false });
  const ws = container.config.addWorkspace(makeWorkspace(t.dir, "proj"), "Proj");
  const app = createApp(container.deps, { port: () => 7777, publicUrl: () => "https://hub.tail.ts.net" });
  const as = (user: string) => {
    const { token, device } = container.deps.devices.create(`${user}'s phone`, user);
    const auth = { Authorization: `Bearer ${token}` };
    const call = (method: string, path: string, payload?: unknown) =>
      app.request(path, { method, headers: { ...auth, ...(payload === undefined ? {} : { "Content-Type": "application/json" }) }, body: payload === undefined ? undefined : JSON.stringify(payload) });
    return { device, auth, call };
  };
  cleanups.push(async () => {
    await container.shutdown();
    t.cleanup();
  });
  return { container, app, ws, yigit: as("yigit"), efe: as("efe") };
}

const settle = () => new Promise((r) => setTimeout(r, 30));

describe("users on one hub", () => {
  it("tells a device who it belongs to", async () => {
    const { efe } = setup();
    const me = await body(efe.call("GET", "/v1/me"), MeSchema);
    expect(me.user.id).toBe("efe");
    expect(me.users.map((u) => u.id).sort()).toEqual(["efe", "yigit"]);
  });

  it("keeps chats apart: efe can't list, read, change, cancel or delete yigit's task", async () => {
    const { ws, yigit, efe } = setup();
    const task = await body(yigit.call("POST", "/v1/tasks", { workspaceId: ws.id, prompt: "secret plan", mode: "plan" }), TaskSchema);
    await settle();
    expect((await body(yigit.call("GET", "/v1/tasks"), TaskPageSchema)).items.map((t) => t.id)).toEqual([task.id]);
    expect((await body(efe.call("GET", "/v1/tasks"), TaskPageSchema)).items).toEqual([]);
    // 404, not 403: the id doesn't reveal that the chat exists.
    expect((await efe.call("GET", `/v1/tasks/${task.id}`)).status).toBe(404);
    expect((await efe.call("PATCH", `/v1/tasks/${task.id}`, { title: "mine now" })).status).toBe(404);
    expect((await efe.call("POST", `/v1/tasks/${task.id}/cancel`)).status).toBe(404);
    expect((await efe.call("DELETE", `/v1/tasks/${task.id}`)).status).toBe(404);
    // Nor continue it as a follow-up.
    expect((await efe.call("POST", "/v1/tasks", { workspaceId: ws.id, prompt: "and?", mode: "plan", continueTaskId: task.id })).status).toBe(404);
    expect((await yigit.call("GET", `/v1/tasks/${task.id}`)).status).toBe(200);
  });

  it("sends each user only their own task events", async () => {
    const { container, ws, yigit } = setup();
    const task = await body(yigit.call("POST", "/v1/tasks", { workspaceId: ws.id, prompt: "hi", mode: "plan" }), TaskSchema);
    await settle();
    const events = container.deps.bus.since(0).events.filter((e) => e.type === "task.updated" && e.task.id === task.id);
    expect(events.length).toBeGreaterThan(0);
    for (const e of events) {
      expect(container.deps.canSee("yigit", e)).toBe(true);
      expect(container.deps.canSee("efe", e)).toBe(false);
    }
  });

  it("keeps artifacts with the user whose chat showed them", async () => {
    const { container, ws, yigit, efe } = setup();
    const task = await body(yigit.call("POST", "/v1/tasks", { workspaceId: ws.id, prompt: "chart it", mode: "plan" }), TaskSchema);
    await settle();
    const a = container.deps.artifacts.show({ title: "Sales", kind: "markdown", content: "# up", taskId: task.id, workspaceId: ws.id });
    expect((await body(yigit.call("GET", "/v1/artifacts"), ArtifactSchema.array())).map((x) => x.id)).toEqual([a.id]);
    expect(await body(efe.call("GET", "/v1/artifacts"), ArtifactSchema.array())).toEqual([]);
    expect((await efe.call("GET", `/v1/artifacts/${a.id}`)).status).toBe(404);
    expect((await efe.call("PATCH", `/v1/artifacts/${a.id}`, { pinned: true })).status).toBe(404);
    expect((await efe.call("DELETE", `/v1/artifacts/${a.id}`)).status).toBe(404);
    const updated = container.deps.bus.since(0).events.filter((e) => e.type === "artifact.updated");
    expect(updated.length).toBeGreaterThan(0);
    for (const e of updated) expect(container.deps.canSee("efe", e)).toBe(false);
    // Pinned, it outlives its chat and stays yigit's.
    expect((await yigit.call("PATCH", `/v1/artifacts/${a.id}`, { pinned: true })).status).toBe(200);
    expect((await yigit.call("DELETE", `/v1/tasks/${task.id}`)).status).toBe(204);
    await settle();
    expect((await yigit.call("GET", `/v1/artifacts/${a.id}`)).status).toBe(200);
    expect((await efe.call("GET", `/v1/artifacts/${a.id}`)).status).toBe(404);
  });

  it("reads memory as the device's user: own pages and the team's, not the other person's", async () => {
    const { container, yigit, efe } = setup();
    container.deps.brain.for("yigit").put("people/ada", { body: "# Ada\n\nprivate note" });
    container.deps.brain.for("yigit").put("team/projects/hub", { body: "# Hub\n\nshared plan" });
    expect((await yigit.call("GET", "/v1/brain/pages/people%2Fada")).status).toBe(200);
    expect((await efe.call("GET", "/v1/brain/pages/people%2Fada")).status).toBe(404);
    expect((await efe.call("GET", "/v1/brain/pages/team%2Fprojects%2Fhub")).status).toBe(200);
    expect((await efe.call("DELETE", "/v1/brain/pages/people%2Fada")).status).toBe(404);
    const found = (await (await efe.call("GET", "/v1/brain/search?q=note")).json()) as unknown[];
    expect(found).toEqual([]);
  });

  it("shows a project only to its members, and sharing lets the other user in", async () => {
    const { ws, yigit, efe } = setup();
    // Projects from before users belong to the first user until shared.
    expect((await body(yigit.call("GET", "/v1/workspaces"), WorkspaceSchema.array())).map((w) => w.id)).toEqual([ws.id]);
    expect(await body(efe.call("GET", "/v1/workspaces"), WorkspaceSchema.array())).toEqual([]);
    expect((await efe.call("GET", `/v1/workspaces/${ws.id}/tree?path=`)).status).toBe(404);
    expect((await efe.call("PATCH", `/v1/workspaces/${ws.id}`, { name: "mine" })).status).toBe(404);
    expect((await efe.call("POST", "/v1/tasks", { workspaceId: ws.id, prompt: "hi", mode: "plan" })).status).toBe(404);
    expect((await efe.call("PUT", `/v1/workspaces/${ws.id}/members`, { members: ["efe"] })).status).toBe(404);
    // yigit can't lock himself out, nor add someone who doesn't exist.
    expect((await yigit.call("PUT", `/v1/workspaces/${ws.id}/members`, { members: ["efe"] })).status).toBe(422);
    expect((await yigit.call("PUT", `/v1/workspaces/${ws.id}/members`, { members: ["yigit", "zed"] })).status).toBe(422);
    const shared = await body(yigit.call("PUT", `/v1/workspaces/${ws.id}/members`, { members: ["yigit", "efe"] }), WorkspaceSchema);
    expect(shared.members).toEqual(["efe", "yigit"]);
    expect((await body(efe.call("GET", "/v1/workspaces"), WorkspaceSchema.array())).map((w) => w.id)).toEqual([ws.id]);
    expect((await efe.call("GET", `/v1/workspaces/${ws.id}/tree?path=`)).status).toBe(200);
    // Both work in it; each still sees only their own chats there.
    const t1 = await body(efe.call("POST", "/v1/tasks", { workspaceId: ws.id, prompt: "efe here", mode: "plan" }), TaskSchema);
    await settle();
    expect((await body(yigit.call("GET", "/v1/tasks"), TaskPageSchema)).items.map((t) => t.id)).not.toContain(t1.id);
    // Unshared again: efe loses it.
    await body(efe.call("PUT", `/v1/workspaces/${ws.id}/members`, { members: ["efe"] }), WorkspaceSchema);
    expect((await yigit.call("GET", `/v1/workspaces/${ws.id}/tree?path=`)).status).toBe(404);
  });

  it("tells the other user the moment someone saves to team memory", async () => {
    const { container } = setup();
    // As a task of efe's would through brain_put.
    container.deps.brain.for("efe").put("team/decisions/release", { body: "# Release\n\nFridays only" });
    container.deps.brain.for("efe").put("notes/private", { body: "# Mine" });
    const shared = container.deps.bus.since(0).events.filter((e) => e.type === "shared");
    expect(shared).toHaveLength(1);
    expect(shared[0]).toMatchObject({ kind: "brain", id: "team/decisions/release", title: "Release", by: "efe", byName: "Efe" });
    expect(container.deps.canSee("yigit", shared[0]!)).toBe(true);
    expect(container.deps.canSee("efe", shared[0]!)).toBe(false);
  });

  it("lists and revokes only your own devices", async () => {
    const { yigit, efe } = setup();
    const list = await body(efe.call("GET", "/v1/devices"), DeviceSchema.array());
    expect(list.map((d) => d.id)).toEqual([efe.device.id]);
    expect((await efe.call("DELETE", `/v1/devices/${yigit.device.id}`)).status).toBe(404);
    expect((await yigit.call("GET", "/v1/devices")).status).toBe(200);
  });

  it("pairs a new device as the user who asked for the code", async () => {
    const { app, efe } = setup();
    const code = await body(efe.call("POST", "/v1/devices/pair-code"), DevicePairCodeSchema);
    expect(code.url).toContain("#pair=");
    const res = await app.request("/v1/pair", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: code.code, deviceName: "Efe's laptop" }) });
    expect(res.status).toBe(201);
    const pair = PairResponseSchema.parse(await res.json());
    expect(pair.user?.id).toBe("efe");
  });
});
