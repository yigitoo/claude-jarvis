import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { TaskPageSchema, TaskSchema, TrashTasksResultSchema } from "@superskill/protocol";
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
const DAY = 24 * 60 * 60 * 1000;

function setup() {
  const t = tmpDir();
  let now = Date.parse("2026-12-07T10:00:00.000Z");
  const clock = { now: () => now };
  const container: Container = createContainer({ home: join(t.dir, "home"), adapters: [quick], adminSecret: null, startSchedules: false, clock });
  const ws = container.config.addWorkspace(makeWorkspace(t.dir, "proj"), "Proj");
  const other = container.config.addWorkspace(makeWorkspace(t.dir, "other"), "Other");
  const app = createApp(container.deps, { port: () => 7777, publicUrl: () => "https://hub.tail.ts.net" });
  const as = (user: string) => {
    const { token } = container.deps.devices.create(`${user}'s phone`, user);
    return (method: string, path: string, payload?: unknown) =>
      app.request(path, { method, headers: { Authorization: `Bearer ${token}`, ...(payload === undefined ? {} : { "Content-Type": "application/json" }) }, body: payload === undefined ? undefined : JSON.stringify(payload) });
  };
  cleanups.push(async () => {
    await container.shutdown();
    t.cleanup();
  });
  return { container, ws, other, yigit: as("yigit"), efe: as("efe"), advance: (ms: number) => (now += ms) };
}

const settle = () => new Promise((r) => setTimeout(r, 40));

describe("deleting a project's chats", () => {
  it("moves them to Archived for 2 days, then removes them for good; restore and delete-now work meanwhile", async () => {
    const { container, ws, other, yigit, efe, advance } = setup();
    const start = (call: typeof yigit, workspaceId: string, prompt: string) => body(call("POST", "/v1/tasks", { workspaceId, prompt, mode: "plan" }), TaskSchema);
    const a = await start(yigit, ws.id, "one");
    const b = await start(yigit, ws.id, "two");
    const c = await start(yigit, ws.id, "three");
    const keep = await start(yigit, other.id, "other project");
    await settle();
    await start(yigit, ws.id, "and more").then(async (t) => {
      // A follow-up in the same chat goes with it.
      await settle();
      return yigit("POST", "/v1/tasks", { workspaceId: ws.id, prompt: "follow", mode: "plan", continueTaskId: t.id });
    });
    await settle();

    // Efe can't delete Yiğit's chats: the route works on his own only.
    expect((await body(efe("POST", "/v1/tasks/trash", { workspaceId: ws.id }), TrashTasksResultSchema)).trashed).toBe(0);

    const res = await body(yigit("POST", "/v1/tasks/trash", { workspaceId: ws.id }), TrashTasksResultSchema);
    expect(res).toMatchObject({ trashed: 4, skipped: 0, deleteAt: "2026-12-09T10:00:00.000Z" });
    const visible = await body(yigit("GET", `/v1/tasks?workspaceId=${ws.id}`), TaskPageSchema);
    expect(visible.items).toHaveLength(0);
    const archived = await body(yigit("GET", "/v1/tasks?archived=true"), TaskPageSchema);
    expect(archived.items.every((t) => t.deleteAt === res.deleteAt)).toBe(true);
    expect((await body(yigit("GET", "/v1/tasks"), TaskPageSchema)).items.map((t) => t.id)).toEqual([keep.id]);

    // Restore one, delete one now.
    const restored = await body(yigit("PATCH", `/v1/tasks/${a.id}`, { trashed: false }), TaskSchema);
    expect(restored.archivedAt ?? null).toBeNull();
    expect(restored.deleteAt ?? null).toBeNull();
    expect((await yigit("DELETE", `/v1/tasks/${b.id}`)).status).toBe(204);

    // Not yet: a day later everything still waits.
    advance(1 * DAY);
    expect(container.deps.tasks.purgeExpired()).toBe(0);
    advance(1 * DAY + 1);
    expect(container.deps.tasks.purgeExpired()).toBe(2);
    expect((await yigit("GET", `/v1/tasks/${c.id}`)).status).toBe(404);
    expect((await yigit("GET", `/v1/tasks/${a.id}`)).status).toBe(200);
    expect((await yigit("GET", `/v1/tasks/${keep.id}`)).status).toBe(200);
  });

  it("deletes a single chat softly with trashed:true, and continuing it brings it back", async () => {
    const { ws, yigit } = setup();
    const t = await body(yigit("POST", "/v1/tasks", { workspaceId: ws.id, prompt: "one", mode: "plan" }), TaskSchema);
    await settle();
    const trashed = await body(yigit("PATCH", `/v1/tasks/${t.id}`, { trashed: true }), TaskSchema);
    expect(trashed.archivedAt).toBeTruthy();
    expect(trashed.deleteAt).toBe("2026-12-09T10:00:00.000Z");
    await yigit("POST", "/v1/tasks", { workspaceId: ws.id, prompt: "again", mode: "plan", continueTaskId: t.id });
    const detail = (await (await yigit("GET", `/v1/tasks/${t.id}`)).json()) as { task: { deleteAt?: string | null; archivedAt?: string | null } };
    expect(detail.task.deleteAt ?? null).toBeNull();
    expect(detail.task.archivedAt ?? null).toBeNull();
  });
});
