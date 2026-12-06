import { mkdirSync, writeFileSync } from "node:fs";
import { Hono } from "hono";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ActionSchema, ArtifactSchema, BrainPageSchema, DeviceSchema, GestureBindingSchema, HealthSchema, PairResponseSchema, ProblemSchema, TaskPageSchema, TaskSchema, WorkspaceSchema } from "@superskill/protocol";
import { createContainer, type Container } from "../src/daemon/container.js";
import { createApp } from "../src/http/app.js";
import { registerStatic } from "../src/http/static.js";
import type { AppEnv } from "../src/http/types.js";
import { BrainPageDetailSchema } from "@superskill/protocol";
import { FakeAdapter, body, makeWorkspace, tmpDir } from "./helpers.js";

const cleanups: Array<() => void | Promise<void>> = [];
afterEach(async () => {
  for (const c of cleanups.splice(0)) await c();
});

/** Fake agent that finishes immediately. */
const quick = new FakeAdapter(async function* () {
  yield { kind: "result", ok: true, text: "done" };
});

function setup() {
  const t = tmpDir();
  const home = join(t.dir, "home");
  const container: Container = createContainer({ home, adapters: [quick], adminSecret: null });
  const ws = container.config.addWorkspace(makeWorkspace(t.dir, "proj"), "Proj");
  mkdirSync(join(ws.path, "docs", "superskill"), { recursive: true });
  const app = createApp(container.deps, { port: () => 7777, publicUrl: () => "https://box.tail.ts.net" });
  const { token, device } = container.deps.devices.create("Test phone");
  const auth = { Authorization: `Bearer ${token}` };
  cleanups.push(async () => {
    await container.shutdown();
    t.cleanup();
  });
  const req = (path: string, init: RequestInit = {}) => app.request(path, init);
  const json = (method: string, path: string, body: unknown, headers: Record<string, string> = {}) =>
    req(path, { method, headers: { ...auth, "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
  return { container, app, ws, token, device, auth, req, json };
}

async function expectProblem(res: Response, status: number, code?: string) {
  expect(res.status).toBe(status);
  expect(res.headers.get("content-type")).toContain("application/problem+json");
  const p = ProblemSchema.parse(await res.json());
  if (code) expect(p.code).toBe(code);
  return p;
}

describe("public routes", () => {
  it("GET /v1/health needs no auth but tells a stranger nothing about the machine", async () => {
    const { req } = setup();
    const res = await req("/v1/health");
    expect(res.status).toBe(200);
    const anon = HealthSchema.parse(await res.json());
    expect(anon.agents).toBeUndefined();
    expect(anon.brain).toBeUndefined();
    expect(anon.claude.detail).toBeUndefined();
  });

  it("GET /v1/health with a device token gives agents and memory, matching the schema", async () => {
    const { req, auth } = setup();
    const res = await req("/v1/health", { headers: auth });
    expect(res.status).toBe(200);
    const h = HealthSchema.parse(await res.json());
    expect(h.claude.available).toBe(true);
    expect(h.agents?.[0]).toMatchObject({ id: "claude-code", isDefault: true });
    // A fresh hub seeds one profile page per user (yigit, efe).
    expect(h.brain).toEqual({ enabled: true, pages: 2 });
  });

  it("sets strict security headers and no CORS headers", async () => {
    const { req } = setup();
    const res = await req("/v1/health", { headers: { Origin: "https://box.tail.ts.net" } });
    expect(res.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
    expect(res.headers.get("referrer-policy")).toBe("no-referrer");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("refuses cross-origin API calls", async () => {
    const { req, auth } = setup();
    await expectProblem(await req("/v1/workspaces", { headers: { ...auth, Origin: "https://evil.example" } }), 403, "forbidden");
  });

  it("pairs with a valid single-use code", async () => {
    const { container, req } = setup();
    const { code } = container.deps.pairing.create();
    const body = JSON.stringify({ code, deviceName: "iPhone" });
    const headers = { "Content-Type": "application/json" };
    const res = await req("/v1/pair", { method: "POST", headers, body });
    expect(res.status).toBe(201);
    const pair = PairResponseSchema.parse(await res.json());
    expect(container.deps.devices.authenticate(pair.token)?.name).toBe("iPhone");
    await expectProblem(await req("/v1/pair", { method: "POST", headers, body }), 401, "invalid_pair_code");
  });

  it("rate-limits /v1/pair to 5 per minute per IP", async () => {
    const { req } = setup();
    const body = JSON.stringify({ code: "WRONGWRONG", deviceName: "x" });
    for (let i = 0; i < 5; i++) expect((await req("/v1/pair", { method: "POST", headers: { "Content-Type": "application/json" }, body })).status).toBe(401);
    const res = await req("/v1/pair", { method: "POST", headers: { "Content-Type": "application/json" }, body });
    await expectProblem(res, 429, "rate_limited");
    expect(res.headers.get("retry-after")).toBeTruthy();
  });
});

describe("auth", () => {
  it("401 problem without or with a bad token, then 429 after repeated failures", async () => {
    const { req, auth } = setup();
    await expectProblem(await req("/v1/workspaces"), 401, "unauthorized");
    for (let i = 0; i < 9; i++) await req("/v1/workspaces", { headers: { Authorization: `Bearer ${"x".repeat(43)}` } });
    await expectProblem(await req("/v1/workspaces", { headers: { Authorization: `Bearer ${"x".repeat(43)}` } }), 429, "rate_limited");
    // A paired device on the same address still gets in: only failures are blocked.
    expect((await req("/v1/workspaces", { headers: auth })).status).toBe(200);
  });

  it("lists devices with `current` and revocation kills the token", async () => {
    const { req, auth, device } = setup();
    const list = DeviceSchema.array().parse(await (await req("/v1/devices", { headers: auth })).json());
    expect(list).toEqual([expect.objectContaining({ id: device.id, current: true })]);
    expect((await req(`/v1/devices/${device.id}`, { method: "DELETE", headers: auth })).status).toBe(204);
    await expectProblem(await req("/v1/devices", { headers: auth }), 401);
  });
});

describe("workspaces + tasks", () => {
  it("lists workspaces read-only; there is no API to add one", async () => {
    const { req, auth, json, ws } = setup();
    const list = WorkspaceSchema.array().parse(await (await req("/v1/workspaces", { headers: auth })).json());
    expect(list).toEqual([{ id: ws.id, name: "Proj", path: ws.path, contextFiles: [], hasSuperskill: true, members: ["yigit"] }]);
    await expectProblem(await json("POST", "/v1/workspaces", { path: "/" }), 404);
  });

  it("validates task bodies with the protocol schema (422 problem)", async () => {
    const { json, ws } = setup();
    const p = await expectProblem(await json("POST", "/v1/tasks", { workspaceId: ws.id, prompt: "" }), 422, "validation_failed");
    expect(p.detail).toContain("prompt");
    await expectProblem(await json("POST", "/v1/tasks", { workspaceId: ws.id, prompt: "x", mode: "yolo" }), 422);
    await expectProblem(await json("POST", "/v1/tasks", { workspaceId: "nope", prompt: "x" }), 404, "workspace_not_allowed");
  });

  it("rejects malformed JSON and bad ids", async () => {
    const { req, auth } = setup();
    await expectProblem(await req("/v1/tasks", { method: "POST", headers: { ...auth, "Content-Type": "application/json" }, body: "{" }), 400, "bad_request");
    await expectProblem(await req("/v1/tasks/bad%20id", { headers: auth }), 422);
    await expectProblem(await req("/v1/tasks/t_missing", { headers: auth }), 404, "not_found");
  });

  it("honours Idempotency-Key: same key + body -> same task; different body -> 422", async () => {
    const { json, ws } = setup();
    const body = { workspaceId: ws.id, prompt: "hello", mode: "ask" };
    const key = { "Idempotency-Key": "550e8400-e29b-41d4-a716-446655440000" };
    const a = await json("POST", "/v1/tasks", body, key);
    expect(a.status).toBe(201);
    const b = await json("POST", "/v1/tasks", body, key);
    expect(b.status).toBe(200);
    expect(TaskSchema.parse(await b.json()).id).toBe(TaskSchema.parse(await a.json()).id);
    await expectProblem(await json("POST", "/v1/tasks", { ...body, prompt: "other" }, key), 422, "idempotency_key_reused");
    await expectProblem(await json("POST", "/v1/tasks", body, { "Idempotency-Key": "bad key" }), 400);
  });

  it("paginates newest first with a cursor and filters", async () => {
    const { json, req, auth, ws } = setup();
    for (let i = 0; i < 3; i++) await json("POST", "/v1/tasks", { workspaceId: ws.id, prompt: `p${i}`, mode: "ask" });
    const page1 = TaskPageSchema.parse(await (await req("/v1/tasks?limit=2", { headers: auth })).json());
    expect(page1.items).toHaveLength(2);
    expect(page1.nextCursor).not.toBeNull();
    const page2 = TaskPageSchema.parse(await (await req(`/v1/tasks?limit=2&cursor=${page1.nextCursor}`, { headers: auth })).json());
    expect(page2.items).toHaveLength(1);
    expect(page2.nextCursor).toBeNull();
    expect(new Set([...page1.items, ...page2.items].map((t) => t.id)).size).toBe(3);
    await expectProblem(await req("/v1/tasks?limit=1000", { headers: auth }), 422);
    await expectProblem(await req("/v1/tasks?status=bogus", { headers: auth }), 422);
  });
});

describe("brain, artifacts, gestures, approvals", () => {
  it("serves brain search and multi-segment page slugs", async () => {
    const { container, req, auth } = setup();
    container.deps.brain.for("yigit").put("projects/acme/decisions/auth", { title: "Auth", body: "Passkeys for [[projects/acme]]" });
    const hits = await body(req("/v1/brain/search?q=passkeys", { headers: auth }), BrainPageSchema.array());
    expect(hits[0]?.slug).toBe("projects/acme/decisions/auth");
    const page = await body(req("/v1/brain/pages/projects/acme/decisions/auth", { headers: auth }), BrainPageDetailSchema);
    expect(page.markdown).toContain("Passkeys");
    await expectProblem(await req("/v1/brain/pages/nope", { headers: auth }), 404);
    // A bare "%" (already decoded once by the router) is a missing page, not a crash.
    expect((await req("/v1/brain/pages/%25", { headers: auth })).status).toBeLessThan(500);
    await expectProblem(await req("/v1/brain/search", { headers: auth }), 422);
  });

  it("html artifact view requires bearer auth and carries the sandbox CSP", async () => {
    const { container, req, auth, json } = setup();
    const a = container.deps.artifacts.show({ title: "R", kind: "html", content: "<p>x</p>", taskId: null, workspaceId: null });
    await expectProblem(await req(`/v1/artifacts/${a.id}/view`), 401);
    const res = await req(`/v1/artifacts/${a.id}/view`, { headers: auth });
    expect(res.headers.get("content-security-policy")).toBe("default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'");
    expect(await res.text()).toBe("<p>x</p>");
    expect((await body(json("PATCH", `/v1/artifacts/${a.id}`, { pinned: true }), ArtifactSchema)).pinned).toBe(true);
    await expectProblem(await json("PATCH", `/v1/artifacts/${a.id}`, { title: "hack" }), 422);
    const list = await body(req("/v1/artifacts?pinned=true", { headers: auth }), ArtifactSchema.array());
    expect(list).toHaveLength(1);
    expect((await req(`/v1/artifacts/${a.id}`, { method: "DELETE", headers: auth })).status).toBe(204);
  });

  it("gesture bindings must reference existing actions", async () => {
    const { container, json, req, auth } = setup();
    container.config.addAction({ name: "Pause", kind: "media", target: "play-pause", phrases: ["pause"], confirm: false });
    await expectProblem(await json("PUT", "/v1/gestures", [{ gesture: "Open_Palm", actionId: "ghost" }]), 422);
    expect((await json("PUT", "/v1/gestures", [{ gesture: "Open_Palm", actionId: "pause" }])).status).toBe(200);
    expect(await body(req("/v1/gestures", { headers: auth }), GestureBindingSchema.array())).toEqual([{ gesture: "Open_Palm", actionId: "pause", holdMs: 600 }]);
    const actions = await body(req("/v1/actions", { headers: auth }), ActionSchema.array());
    expect(actions[0]).toMatchObject({ id: "pause", kind: "media", phrases: ["pause"] });
  });

  it("approvals: unknown id 404, list validates status", async () => {
    const { json, req, auth } = setup();
    await expectProblem(await json("POST", "/v1/approvals/a_missing", { decision: "allow" }), 404);
    await expectProblem(await json("POST", "/v1/approvals/a_missing", { decision: "maybe" }), 422);
    expect(await (await req("/v1/approvals?status=pending", { headers: auth })).json()).toEqual([]);
  });

  it("unknown routes are problem+json 404", async () => {
    const { req, auth } = setup();
    await expectProblem(await req("/v1/nope", { headers: auth }), 404);
  });
});

describe("static PWA", () => {
  it("serves index.html for SPA routes like /hud, real files as-is, and never shadows the API", async () => {
    const t = tmpDir();
    cleanups.push(() => t.cleanup());
    const dir = join(t.dir, "dist");
    mkdirSync(join(dir, "assets"), { recursive: true });
    writeFileSync(join(dir, "index.html"), "<!doctype html><title>Jarvis</title>");
    writeFileSync(join(dir, "assets", "app.js"), "console.log(1)");
    const app = new Hono<AppEnv>();
    registerStatic(app, dir);
    for (const path of ["/", "/hud", "/hud/", "/tasks/t_1"]) {
      const res = await app.request(path);
      expect(res.status, path).toBe(200);
      expect(await res.text()).toContain("<title>Jarvis</title>");
    }
    expect(await (await app.request("/assets/app.js")).text()).toBe("console.log(1)");
    expect((await app.request("/missing.js")).status).toBe(404);
    expect((await app.request("/v1/nope")).status).toBe(404);
    expect((await app.request("/../../etc/passwd")).status).not.toBe(500);
  });
});
