import { z } from "zod";
import {
  ActionSchema, ApprovalSchema, ArtifactContentSchema, ArtifactSchema, BrainPageDetailSchema, BrainPageSchema, CreateTaskRequestSchema, DeviceSchema,
  GestureBindingSchema, HealthSchema, PairRequestSchema, PatchArtifactRequestSchema, PairResponseSchema, ResolveApprovalRequestSchema, RunActionRequestSchema,
  RunActionResponseSchema, TaskDetailSchema, TaskPageSchema, TaskSchema, WorkspaceSchema, routes, type Task,
} from "@superskill/protocol";
import { iso } from "./clock.ts";
import { brainPages } from "./content.ts";
import { json, noContent, problem, type Ctx } from "./http.ts";
import { resolveApproval, runTask } from "./scenario.ts";
import type { MockState } from "./state.ts";

type Handler = (s: MockState, ctx: Ctx) => void | Promise<void>;
type RouteName = keyof typeof routes;

const brainList = () =>
  Object.entries(brainPages).map(([slug, p]) => BrainPageSchema.parse({ slug, title: p.title, type: p.type, updatedAt: iso(slug.length * 3_600_000), excerpt: p.markdown.replace(/\[\[|\]\]|\*\*|^#+ |^- /gm, "").replace(/\s+/g, " ").slice(0, 160) }));

const handlers: Record<RouteName, Handler> = {
  health: (s, c) => json(c, HealthSchema, s.health),
  pair: (s, c) => {
    const req = PairRequestSchema.parse(c.body);
    if (!s.pairCodes.has(req.code)) return problem(c, 401, "Invalid or expired code", "invalid_code");
    s.pairCodes.delete(req.code);
    const id = s.nextId("dev");
    const token = `mock-${id}-${"x".repeat(32)}`;
    s.devices.set(id, { id, name: req.deviceName, createdAt: iso(), lastSeenAt: iso(), current: false, token });
    json(c, PairResponseSchema, { deviceId: id, token, computerName: s.health.name });
  },
  devices: (s, c) => json(c, z.array(DeviceSchema), [...s.devices.values()].map(({ token: _t, ...d }) => ({ ...d, current: d.id === c.deviceId }))),
  revokeDevice: (s, c) => (s.devices.delete(c.params.id ?? "") ? noContent(c) : problem(c, 404, "No such device")),
  workspaces: (s, c) => json(c, z.array(WorkspaceSchema), s.workspaces),
  listTasks: (s, c) => {
    const ws = c.url.searchParams.get("workspaceId");
    const items = [...s.tasks.values()].map((r) => r.task).filter((t) => !ws || t.workspaceId === ws).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    json(c, TaskPageSchema, { items, nextCursor: null });
  },
  getTask: (s, c) => {
    const rec = s.tasks.get(c.params.id ?? "");
    return rec ? json(c, TaskDetailSchema, rec) : problem(c, 404, "No such task");
  },
  createTask: (s, c) => {
    const key = String(c.req.headers["idempotency-key"] ?? "");
    const existing = key ? s.tasks.get(s.idempotency.get(key) ?? "") : undefined;
    if (existing) return json(c, TaskSchema, existing.task);
    const req = CreateTaskRequestSchema.parse(c.body);
    const task: Task = {
      id: s.nextId("t"), workspaceId: req.workspaceId, prompt: req.prompt, mode: req.mode, status: "queued", title: req.prompt.slice(0, 60),
      createdAt: iso(), updatedAt: iso(), createdBy: c.deviceId ?? "local", continueTaskId: req.continueTaskId ?? null, result: null, error: null, usage: null, agent: req.agent ?? "claude-code",
    };
    s.tasks.set(task.id, { task, events: [] });
    if (key) s.idempotency.set(key, task.id);
    s.emit({ type: "task.updated", task });
    void runTask(s, task.id);
    json(c, TaskSchema, task, 201);
  },
  cancelTask: (s, c) => {
    const rec = s.tasks.get(c.params.id ?? "");
    if (!rec) return problem(c, 404, "No such task");
    rec.task = { ...rec.task, status: "cancelled", updatedAt: iso() };
    s.emit({ type: "task.updated", task: rec.task });
    json(c, TaskSchema, rec.task);
  },
  listApprovals: (s, c) => {
    const status = c.url.searchParams.get("status");
    json(c, z.array(ApprovalSchema), [...s.approvals.values()].filter((a) => !status || a.status === status));
  },
  resolveApproval: (s, c) => {
    const req = ResolveApprovalRequestSchema.parse(c.body);
    const a = resolveApproval(s, c.params.id ?? "", req.decision);
    return a ? json(c, ApprovalSchema, a) : problem(c, 404, "No such approval");
  },
  events: () => undefined, // handled by the SSE endpoint in server.ts
  brainSearch: (_s, c) => {
    const q = (c.url.searchParams.get("q") ?? "").toLowerCase();
    if (!q) return problem(c, 422, "q is required"); // same as the daemon
    json(c, z.array(BrainPageSchema), brainList().filter((p) => `${p.title} ${p.excerpt} ${p.slug}`.toLowerCase().includes(q)));
  },
  brainPage: (_s, c) => {
    const slug = c.params.slug ?? "";
    const page = brainList().find((p) => p.slug === slug);
    if (!page) return problem(c, 404, "No such page");
    const markdown = brainPages[slug as keyof typeof brainPages].markdown;
    const backlinks = Object.entries(brainPages).filter(([k, p]) => k !== slug && p.markdown.includes(`[[${slug}]]`)).map(([k]) => k);
    json(c, BrainPageDetailSchema, { page, markdown, backlinks });
  },
  listActions: (s, c) => json(c, z.array(ActionSchema), s.actions),
  runAction: (s, c) => {
    const { via } = RunActionRequestSchema.parse(c.body);
    const action = s.actions.find((a) => a.id === c.params.id);
    if (!action) return problem(c, 404, "No such action");
    s.emit({ type: "action.ran", actionId: action.id, via, ok: true });
    json(c, RunActionResponseSchema, { ok: true });
  },
  getGestures: (s, c) => json(c, z.array(GestureBindingSchema), s.gestures),
  putGestures: (s, c) => {
    s.gestures = z.array(GestureBindingSchema).parse(c.body);
    json(c, z.array(GestureBindingSchema), s.gestures);
  },
  listArtifacts: (s, c) => {
    const taskId = c.url.searchParams.get("taskId");
    const list = [...s.artifacts.values()].map((r) => r.artifact).filter((a) => !taskId || a.taskId === taskId).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    json(c, z.array(ArtifactSchema), list);
  },
  getArtifact: (s, c) => {
    const rec = s.artifacts.get(c.params.id ?? "");
    return rec ? json(c, ArtifactContentSchema, { artifact: rec.artifact, content: rec.content }) : problem(c, 404, "No such artifact");
  },
  viewArtifact: (s, c) => {
    const rec = s.artifacts.get(c.params.id ?? "");
    if (!rec?.html) return problem(c, 404, "Not an HTML artifact");
    c.res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": "default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'" });
    c.res.end(rec.html);
  },
  patchArtifact: (s, c) => {
    const rec = s.artifacts.get(c.params.id ?? "");
    if (!rec) return problem(c, 404, "No such artifact");
    const patch = PatchArtifactRequestSchema.parse(c.body);
    rec.artifact = { ...rec.artifact, ...patch, updatedAt: iso() };
    s.emit({ type: "artifact.updated", artifact: rec.artifact });
    json(c, ArtifactSchema, rec.artifact);
  },
  deleteArtifact: (s, c) => {
    if (!s.artifacts.delete(c.params.id ?? "")) return problem(c, 404, "No such artifact");
    s.emit({ type: "artifact.deleted", artifactId: c.params.id ?? "" });
    noContent(c);
  },
};

/** Compile the protocol route table into matchers (same source of truth as the app). */
export const table = (Object.keys(routes) as RouteName[]).map((name) => {
  const [method, template = ""] = routes[name].split(" ");
  const keys: string[] = [];
  const pattern = new RegExp(`^${template.replace(/:(\w+)/g, (_m, k: string) => (keys.push(k), "([^/]+)"))}$`);
  return { name, method, pattern, keys, handler: handlers[name] };
});
