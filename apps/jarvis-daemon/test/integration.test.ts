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
  daemon = await startDaemon({ home, port: 0, adapters: [fake], log: () => {}, heartbeatMs: 200 });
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

  it("wrote a brain digest for the finished task (using the agent's ## Digest)", async () => {
    const hits = await body(fetch(`${base}/v1/brain/search?q=build%20folder`, { headers: auth() }), BrainPageSchema.array());
    const digest = hits.find((h: { slug: string }) => h.slug.startsWith("tasks/"));
    expect(digest).toBeTruthy();
    const page = await body(fetch(`${base}/v1/brain/pages/${digest?.slug}`, { headers: auth() }), BrainPageDetailSchema);
    expect(page.markdown).toContain("Cleaned the build output");
    expect(page.markdown).toContain("`src/clean.ts`");
    expect(page.markdown).toContain("[[projects/");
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
