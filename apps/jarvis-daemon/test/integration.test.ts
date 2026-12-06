import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ApprovalSchema, BrainPageSchema, PairResponseSchema, TaskDetailSchema, TaskPageSchema, TaskSchema, type JarvisEvent, type Task } from "@superskill/protocol";
import { BrainPageDetailSchema } from "@superskill/protocol";
import { AdminClient } from "../src/admin/client.js";
import { ADMIN_HEADER, PairCodeResponseSchema, adminRoutes } from "../src/admin/contract.js";
import { pathsFor } from "../src/config/paths.js";
import { ConfigStore } from "../src/config/config.js";
import { createContainer } from "../src/daemon/container.js";
import { startDaemon, type RunningDaemon } from "../src/daemon/server.js";
import { FakeAdapter, body, makeWorkspace, openSse, tmpDir } from "./helpers.js";

/** Scripted "Claude": asks to delete the build dir (high risk -> phone approval), then finishes. */
const fake = new FakeAdapter(async function* (input) {
  yield { kind: "session", sessionId: `sess-${input.taskId}` };
  yield { kind: "text", text: "Cleaning up. API_KEY=sk-ant-should-not-leak-000000" };
  const decision = await input.canUseTool("Bash", { command: "rm -rf build" }, { signal: input.signal, toolUseId: "tu1" });
  if (decision.behavior === "allow") {
    yield { kind: "tool", toolUseId: "tu1", tool: "Bash", input: { command: "rm -rf build" } };
    yield { kind: "tool_result", toolUseId: "tu1", ok: true, summary: "" };
    yield { kind: "tool", toolUseId: "tu2", tool: "Write", input: { file_path: `${input.cwd}/src/clean.ts` } };
    yield { kind: "tool_result", toolUseId: "tu2", ok: true, summary: "written" };
  }
  if (input.signal.aborted) {
    yield { kind: "result", ok: false, text: "", error: "Cancelled." };
    return;
  }
  yield { kind: "result", ok: true, text: `Build folder ${decision.behavior === "allow" ? "removed" : "kept"}.\n\n## Digest\n- Cleaned the build output`, usage: { inputTokens: 10, outputTokens: 5, costUsd: 0.01, durationMs: 1000 } };
});

let t: ReturnType<typeof tmpDir>;
let daemon: RunningDaemon;
let home: string;
let wsId: string;
let token: string;
let base: string;
const auth = (): Record<string, string> => ({ Authorization: `Bearer ${token}` });
const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  fetch(base + path, { method: "POST", headers: { ...auth(), "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
const isTask = (id: string, status: Task["status"]) => (e: JarvisEvent) => e.type === "task.updated" && e.task.id === id && e.task.status === status;
const pendingApprovals = () => body(fetch(`${base}/v1/approvals?status=pending`, { headers: auth() }), ApprovalSchema.array());

beforeAll(async () => {
  t = tmpDir();
  home = join(t.dir, "home");
  const config = new ConfigStore(home);
  config.init();
  wsId = config.addWorkspace(makeWorkspace(t.dir, "app"), "App").id;
  daemon = await startDaemon({
    home,
    port: 0,
    adapters: [fake],
    log: () => {},
    heartbeatMs: 200,
    checkServer: async (host, path) =>
      host === "down" ? { ok: false, detail: "Couldn't connect to down.", agents: [], path: null } : { ok: true, detail: `Connected to ${host}.`, agents: ["claude-code"], path: path.replace(/^~/, "/home/me") },
  });
  base = daemon.url;
});

afterAll(async () => {
  await daemon?.close();
  t.cleanup();
});

describe("end to end: pair -> task -> approval -> completion", () => {
  it("pairs through the local admin API + POST /v1/pair", async () => {
    const admin = new AdminClient(pathsFor(home));
    const pc = await admin.request("POST", adminRoutes.pairCode, PairCodeResponseSchema);
    expect(pc.code).toMatch(/^[A-Z2-9]{8}$/);
    expect(pc.url).toMatch(/#pair=/);
    const res = await fetch(`${base}/v1/pair`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: pc.code, deviceName: "My phone" }) });
    expect(res.status).toBe(201);
    token = PairResponseSchema.parse(await res.json()).token;
  });

  it("refuses admin calls without the secret or through a proxy", async () => {
    expect((await fetch(base + adminRoutes.pairCode, { method: "POST" })).status).toBe(403);
    const secret = (await import("node:fs")).readFileSync(pathsFor(home).adminSecret, "utf8").trim();
    expect((await fetch(base + adminRoutes.pairCode, { method: "POST", headers: { [ADMIN_HEADER]: secret, "X-Forwarded-For": "100.64.0.1" } })).status).toBe(403);
  });

  it("runs a task with a phone approval and streams everything over SSE", async () => {
    const sse = await openSse(`${base}/v1/events`, auth());
    expect((await sse.next()).type).toBe("heartbeat");
    const res = await post("/v1/tasks", { workspaceId: wsId, prompt: "Delete the build folder", mode: "build" }, { "Idempotency-Key": "k-1" });
    expect(res.status).toBe(201);
    const task = TaskSchema.parse(await res.json());
    expect(task).toMatchObject({ status: "queued", agent: "claude-code", title: "Delete the build folder" });

    const text = await sse.next((e) => e.type === "task.text");
    expect(text.type === "task.text" && text.text).not.toContain("sk-ant-should-not-leak");
    const req = await sse.next((e) => e.type === "approval.requested");
    if (req.type !== "approval.requested") throw new Error("unreachable");
    expect(req.approval).toMatchObject({ taskId: task.id, tool: "Bash", risk: "high", summary: "Run: rm -rf build", status: "pending" });
    await sse.next(isTask(task.id, "waiting_approval"));

    const resolved = await post(`/v1/approvals/${req.approval.id}`, { decision: "allow" });
    expect(resolved.status).toBe(200);
    expect((await post(`/v1/approvals/${req.approval.id}`, { decision: "deny" })).status).toBe(409);
    await sse.next((e) => e.type === "approval.resolved");
    await sse.next((e) => e.type === "task.tool" && e.summary === "Run: rm -rf build");
    const done = await sse.next(isTask(task.id, "succeeded"));
    if (done.type !== "task.updated") throw new Error("unreachable");
    expect(done.task.result).toContain("Build folder removed.");
    expect(done.task.usage).toEqual({ inputTokens: 10, outputTokens: 5, costUsd: 0.01, durationMs: 1000 });
    expect(sse.ids.every((id, i, a) => i === 0 || Number(id) >= Number(a[i - 1]))).toBe(true);
    sse.close();

    const detail = TaskDetailSchema.parse(await (await fetch(`${base}/v1/tasks/${task.id}`, { headers: auth() })).json());
    expect(detail.events.map((e) => e.type)).toEqual(expect.arrayContaining(["task.updated", "task.text", "approval.requested", "approval.resolved", "task.tool", "task.tool_result"]));
    const replay = await post("/v1/tasks", { workspaceId: wsId, prompt: "Delete the build folder", mode: "build" }, { "Idempotency-Key": "k-1" });
    expect(TaskSchema.parse(await replay.json()).id).toBe(task.id);
  });

  it("noted the finished chat in its project's Recent work (using the agent's ## Digest)", async () => {
    const hits = await body(fetch(`${base}/v1/brain/search?q=build%20folder`, { headers: auth() }), BrainPageSchema.array());
    const project = hits.find((h: { slug: string }) => h.slug.startsWith("projects/"));
    expect(project).toBeTruthy();
    expect(hits.some((h: { slug: string }) => h.slug.startsWith("tasks/"))).toBe(false);
    const page = await body(fetch(`${base}/v1/brain/pages/${project?.slug}`, { headers: auth() }), BrainPageDetailSchema);
    expect(page.markdown).toContain("## Recent work");
    expect(page.markdown).toContain("Delete the build folder: Cleaned the build output");
  });

  it("replays missed events with Last-Event-ID", async () => {
    const first = await openSse(`${base}/v1/events`, auth());
    await first.next();
    const res = await post("/v1/tasks", { workspaceId: wsId, prompt: "Again", mode: "build", continueTaskId: undefined });
    const task = TaskSchema.parse(await res.json());
    const created = await first.next((e) => e.type === "task.updated" && e.task.id === task.id);
    first.close();
    const [ap] = await pendingApprovals();
    if (!ap) throw new Error("expected a pending approval");
    await post(`/v1/approvals/${ap.id}`, { decision: "deny", message: "keep it" });

    const second = await openSse(`${base}/v1/events`, { ...auth(), "Last-Event-ID": String(created.seq) });
    const replayed = await second.next(isTask(task.id, "succeeded"));
    if (replayed.type !== "task.updated") throw new Error("unreachable");
    expect(replayed.task.result).toContain("kept");
    expect(Number(second.ids[0])).toBe(created.seq + 1);
    second.close();
  });

  it("resumes the previous session for follow-ups and queues per workspace", async () => {
    const list = (await body(fetch(`${base}/v1/tasks?limit=10`, { headers: auth() }), TaskPageSchema)).items;
    const prev = list.find((x) => x.status === "succeeded")!;
    const a = TaskSchema.parse(await (await post("/v1/tasks", { workspaceId: wsId, prompt: "Follow up", continueTaskId: prev.id })).json());
    const b = TaskSchema.parse(await (await post("/v1/tasks", { workspaceId: wsId, prompt: "Queued behind" })).json());
    await expect.poll(async () => (await pendingApprovals()).length).toBe(1);
    expect(fake.inputs.at(-1)?.resumeSessionId).toBe(`sess-${prev.id}`);
    expect(TaskDetailSchema.parse(await (await fetch(`${base}/v1/tasks/${b.id}`, { headers: auth() })).json()).task.status).toBe("queued");

    const cancelled = TaskSchema.parse(await (await post(`/v1/tasks/${a.id}/cancel`, {})).json());
    expect(["running", "waiting_approval", "cancelled"]).toContain(cancelled.status);
    await expect.poll(async () => TaskDetailSchema.parse(await (await fetch(`${base}/v1/tasks/${a.id}`, { headers: auth() })).json()).task.status).toBe("cancelled");
    await expect.poll(async () => (await pendingApprovals()).length).toBe(1);
    expect(fake.inputs.at(-1)?.taskId).toBe(b.id);
  });

  it("renames, pins, archives and deletes finished tasks; refuses to delete a running one", async () => {
    const req = (method: string, path: string, b?: unknown) => fetch(base + path, { method, headers: { ...auth(), "Content-Type": "application/json" }, body: b === undefined ? undefined : JSON.stringify(b) });
    const list = async (q = "") => (await body(fetch(`${base}/v1/tasks?limit=50${q}`, { headers: auth() }), TaskPageSchema)).items;
    const done = (await list()).find((x) => x.status === "succeeded")!;
    const renamed = TaskSchema.parse(await (await req("PATCH", `/v1/tasks/${done.id}`, { title: "Camera check", pinned: true })).json());
    expect(renamed).toMatchObject({ title: "Camera check", pinned: true, updatedAt: done.updatedAt });
    // Pinning a follow-up pins its chat, which is the first turn the history shows.
    const all = await list();
    const follow = all.find((x) => x.continueTaskId && all.some((p) => p.id === x.continueTaskId && !p.continueTaskId));
    expect(follow).toBeDefined();
    await req("PATCH", `/v1/tasks/${follow!.id}`, { pinned: true });
    const after = await list();
    expect(after.find((x) => x.id === follow!.continueTaskId)?.pinned).toBe(true);
    expect(after.find((x) => x.id === follow!.id)?.pinned).toBeFalsy();
    // Renaming on a follow-up renames the whole chat, its first turn included.
    await req("PATCH", `/v1/tasks/${follow!.id}`, { title: "Whole chat" });
    const renamedChat = await list();
    expect(renamedChat.find((x) => x.id === follow!.continueTaskId)?.title).toBe("Whole chat");
    expect(renamedChat.find((x) => x.id === follow!.id)?.title).toBe("Whole chat");
    await req("PATCH", `/v1/tasks/${done.id}`, { archived: true });
    expect((await list()).some((x) => x.id === done.id)).toBe(false);
    // The chat goes as a whole: its follow-ups are archived with it.
    const archived = await list("&archived=true");
    expect(archived.map((x) => x.id)).toContain(done.id);
    expect(archived.every((x) => x.id === done.id || x.continueTaskId !== null)).toBe(true);
    expect((await req("PATCH", `/v1/tasks/${done.id}`, { nope: 1 })).status).toBe(422);
    const active = (await list()).find((x) => x.status === "running" || x.status === "waiting_approval" || x.status === "queued");
    if (active) expect((await req("DELETE", `/v1/tasks/${active.id}`)).status).toBe(409);
    const sse = await openSse(`${base}/v1/events`, auth());
    await sse.next();
    expect((await req("DELETE", `/v1/tasks/${done.id}`)).status).toBe(204);
    // Other devices learn it is gone.
    expect(await sse.next((e) => e.type === "task.deleted" && e.taskId === done.id)).toMatchObject({ type: "task.deleted" });
    sse.close();
    expect((await req("GET", `/v1/tasks/${done.id}`)).status).toBe(404);
    // Deleting the chat deleted its follow-ups too.
    for (const t of archived) expect((await req("GET", `/v1/tasks/${t.id}`)).status).toBe(404);
  });

  it("renames the computer", async () => {
    const res = await fetch(`${base}/v1/computer`, { method: "PATCH", headers: { ...auth(), "Content-Type": "application/json" }, body: JSON.stringify({ name: "Studio" }) });
    expect(((await res.json()) as { name: string }).name).toBe("Studio");
    expect(((await (await fetch(`${base}/v1/health`, { headers: auth() })).json()) as { name: string }).name).toBe("Studio");
    expect((await fetch(`${base}/v1/computer`, { method: "PATCH", headers: { ...auth(), "Content-Type": "application/json" }, body: JSON.stringify({ name: " " }) })).status).toBe(422);
  });

  it("renames a project, sets its icon and keeps context files", async () => {
    const patch = (body: unknown) => fetch(`${base}/v1/workspaces/${wsId}`, { method: "PATCH", headers: { ...auth(), "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const renamed = (await (await patch({ name: "Jarvis", icon: "rocket" })).json()) as { name: string; icon?: string };
    expect(renamed).toMatchObject({ name: "Jarvis", icon: "rocket" });
    expect((await patch({ path: "/etc" })).status).toBe(422);
    const added = await post(`/v1/workspaces/${wsId}/files`, { name: "brief.md", data: Buffer.from("# Brief").toString("base64") });
    expect(added.status).toBe(201);
    expect(((await added.json()) as { contextFiles: { name: string }[] }).contextFiles.map((f) => f.name)).toEqual(["brief.md"]);
    expect((await post(`/v1/workspaces/${wsId}/files`, { name: "../x", data: "" })).status).toBe(422);
    const removed = await fetch(`${base}/v1/workspaces/${wsId}/files/brief.md`, { method: "DELETE", headers: auth() });
    expect(((await removed.json()) as { contextFiles: unknown[] }).contextFiles).toEqual([]);
    expect(((await (await patch({ icon: null })).json()) as { icon?: string }).icon).toBeUndefined();
  });

  it("adds and removes actions from the app", async () => {
    const created = await post("/v1/actions", { name: "Docs", kind: "open-url", target: "https://example.com", phrases: ["open docs"] });
    expect(created.status).toBe(201);
    const a = (await created.json()) as { id: string; name: string };
    expect(a.name).toBe("Docs");
    expect((await post("/v1/actions", { name: "Bad", kind: "open-url", target: "file:///etc" })).status).toBe(422);
    expect((await post("/v1/actions", { name: "Report", kind: "task", task: { workspaceId: wsId, prompt: "Write the standup" } })).status).toBe(201);
    const listed = (await (await fetch(`${base}/v1/actions`, { headers: auth() })).json()) as { id: string }[];
    expect(listed.map((x) => x.id)).toContain(a.id);
    const del = await fetch(`${base}/v1/actions/${a.id}`, { method: "DELETE", headers: auth() });
    expect(del.status).toBe(200);
    expect((await fetch(`${base}/v1/actions/${a.id}`, { method: "DELETE", headers: auth() })).status).toBe(404);
  });

  it("adds a server project, refuses unreachable ones and removes it", async () => {
    expect((await post("/v1/servers", { host: "-oProxyCommand=x", path: "/srv/app" })).status).toBe(422);
    expect((await post("/v1/servers", { host: "down", path: "/srv/app" })).status).toBe(422);
    const added = await post("/v1/servers", { host: "deploy@box", path: "~/app/" });
    expect(added.status).toBe(201);
    const ws = (await added.json()) as { id: string; host: string; path: string; hasSuperskill: boolean };
    expect(ws).toMatchObject({ host: "deploy@box", path: "/home/me/app", hasSuperskill: false });
    expect((await post("/v1/servers", { host: "deploy@box", path: "~/app" })).status).toBe(422);
    expect((await fetch(`${base}/v1/workspaces/${wsId}`, { method: "DELETE", headers: auth() })).status).toBe(403);
    expect((await fetch(`${base}/v1/workspaces/${ws.id}`, { method: "DELETE", headers: auth() })).status).toBe(204);
    const hosts = (await (await fetch(`${base}/v1/ssh/hosts`, { headers: auth() })).json()) as { hosts: string[] };
    expect(Array.isArray(hosts.hosts)).toBe(true);
  });

  it("runs a terminal task through the admin API, never without the secret", async () => {
    const secret = (await import("node:fs")).readFileSync(pathsFor(home).adminSecret, "utf8").trim();
    const h = { [ADMIN_HEADER]: secret, "Content-Type": "application/json" };
    expect((await fetch(`${base}/_admin/tasks`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ workspaceId: wsId, prompt: "hi" }) })).status).toBe(403);
    const res = await fetch(`${base}/_admin/tasks`, { method: "POST", headers: h, body: JSON.stringify({ workspaceId: wsId, prompt: "hello from the terminal", mode: "ask" }) });
    expect(res.status).toBe(201);
    const t = TaskSchema.parse(await res.json());
    expect(t.createdBy).toBe("terminal");
    expect((await fetch(`${base}/_admin/tasks/${t.id}`, { headers: h })).status).toBe(200);
    expect((await fetch(`${base}/_admin/approvals`, { headers: h })).status).toBe(200);
    await fetch(`${base}/_admin/tasks/${t.id}/cancel`, { method: "POST", headers: h });
  });

  it("serves email status, templates and refuses to send before setup", async () => {
    const st = (await (await fetch(`${base}/v1/email`, { headers: auth() })).json()) as { configured: boolean };
    expect(st.configured).toBe(false);
    expect((await post("/v1/email/send", { to: ["a@x.com"], subject: "s", body: "b" })).status).toBe(409);
    expect((await post("/v1/email/send", { to: ["not-an-address"], subject: "s", body: "b" })).status).toBe(422);
    const tpl = await post("/v1/email/templates", { name: "Thanks", subject: "Thanks {{name}}", body: "Hi {{name}}" });
    expect(tpl.status).toBe(201);
    const { id } = (await tpl.json()) as { id: string };
    expect((await fetch(`${base}/v1/email/templates/${id}`, { method: "DELETE", headers: auth() })).status).toBe(204);
  });

  it("creates, lists, runs and deletes a schedule", async () => {
    const created = await post("/v1/schedules", { title: "Nightly", prompt: "Run the tests", workspaceId: wsId, repeat: "daily", time: "03:00" });
    expect(created.status).toBe(201);
    const s = (await created.json()) as { id: string; nextRunAt: string | null };
    expect(s.nextRunAt).not.toBeNull();
    expect((await post("/v1/schedules", { title: "x", prompt: "p", workspaceId: "missing", repeat: "daily", time: "03:00" })).status).toBe(404);
    expect((await post("/v1/schedules", { title: "x", prompt: "p", workspaceId: wsId, repeat: "daily", time: "25:00" })).status).toBe(422);
    const listed = (await (await fetch(`${base}/v1/schedules`, { headers: auth() })).json()) as { id: string }[];
    expect(listed.map((x) => x.id)).toEqual([s.id]);
    const ran = await post(`/v1/schedules/${s.id}/run`, {});
    expect(ran.status).toBe(201);
    const task = TaskSchema.parse(await ran.json());
    expect(task.createdBy).toBe("scheduler");
    await post(`/v1/tasks/${task.id}/cancel`, {});
    expect((await fetch(`${base}/v1/schedules/${s.id}`, { method: "DELETE", headers: auth() })).status).toBe(204);
  });

  it("marks running tasks failed after a restart", async () => {
    const [pending] = await pendingApprovals();
    if (!pending) throw new Error("expected a pending approval");
    await daemon.close();
    const c = createContainer({ home, adapters: [fake] });
    const task = c.deps.tasks.get(pending.taskId).task;
    expect(task.status).toBe("failed");
    expect(task.error).toMatch(/stopped|restarted/);
    await c.shutdown();
    daemon = await startDaemon({ home, port: 0, adapters: [fake], log: () => {} });
  });
});
