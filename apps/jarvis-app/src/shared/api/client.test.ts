import { describe, expect, it, vi } from "vitest";
import { IDEMPOTENCY_KEY_HEADER, LAST_EVENT_ID_HEADER } from "@superskill/protocol";
import { task } from "../../test/fixtures";
import { ApiError } from "./errors";
import { resolveRoute } from "./http";
import { createApiClient } from "./client";

const TOKEN = "device-token";

function jsonResponse(body: unknown, status = 200, type = "application/json") {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": type } });
}

function setup(respond: () => Response | Promise<Response> = () => jsonResponse(task())) {
  const fetch = vi.fn<typeof globalThis.fetch>(async () => respond());
  const onUnauthorized = vi.fn();
  const api = createApiClient({ baseUrl: "http://daemon/", getToken: () => TOKEN, fetch, onUnauthorized });
  const lastCall = () => {
    const [url, init] = fetch.mock.calls.at(-1) ?? [];
    return { url: String(url), init: init ?? {}, headers: new Headers(init?.headers) };
  };
  return { api, fetch, onUnauthorized, lastCall };
}

describe("resolveRoute", () => {
  it("fills params (encoded) and drops empty query values", () => {
    expect(resolveRoute("brainPage", { slug: "decisions/connectivity" })).toEqual({ method: "GET", path: "/v1/brain/pages/decisions%2Fconnectivity" });
    expect(resolveRoute("listTasks", {}, { workspaceId: "ws_1", cursor: "", limit: 20 }).path).toBe("/v1/tasks?workspaceId=ws_1&limit=20");
  });

  it("throws on a missing param", () => {
    expect(() => resolveRoute("getTask")).toThrow(/Missing route param id/);
  });
});

describe("createApiClient", () => {
  it("sends the bearer token and the Idempotency-Key, and validates the body", async () => {
    const { api, lastCall } = setup();
    const created = await api.createTask({ workspaceId: "ws_1", prompt: "Hi" }, "key-123");
    const { url, init, headers } = lastCall();
    expect(url).toBe("http://daemon/v1/tasks");
    expect(init.method).toBe("POST");
    expect(headers.get("Authorization")).toBe(`Bearer ${TOKEN}`);
    expect(headers.get(IDEMPOTENCY_KEY_HEADER)).toBe("key-123");
    expect(JSON.parse(String(init.body))).toMatchObject({ workspaceId: "ws_1", prompt: "Hi", mode: "build", source: "text" });
    expect(created.id).toBe("t_1");
  });

  it("does not send the token to public routes", async () => {
    const { api, lastCall } = setup(() => jsonResponse({ token: "x".repeat(32), deviceId: "dev_1", computerName: "Mac" }));
    await api.pair({ code: "K7Q4M2XP", deviceName: "Phone" }).catch(() => undefined);
    expect(lastCall().headers.has("Authorization")).toBe(false);
  });

  it("rejects an invalid request before it reaches the network", async () => {
    const { api, fetch } = setup();
    await expect(async () => api.createTask({ workspaceId: "ws_1", prompt: "" }, "k")).rejects.toThrow(/too_small|at least 1/);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("turns problem+json into an ApiError with code and detail", async () => {
    const problem = { type: "about:blank", title: "Too many requests", status: 429, detail: "Slow down", code: "rate_limited" };
    const { api } = setup(() => jsonResponse(problem, 429, "application/problem+json"));
    const error = await api.getTask("t_1").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ kind: "http", status: 429, code: "rate_limited", message: "Slow down" });
  });

  it("falls back to the status line when the error body isn't a problem", async () => {
    const { api } = setup(() => new Response("oops", { status: 502 }));
    await expect(api.getTask("t_1")).rejects.toMatchObject({ kind: "http", status: 502, message: "Request failed (502)" });
  });

  it("reports a response that fails the protocol schema", async () => {
    const { api } = setup(() => jsonResponse({ id: 42 }));
    await expect(api.getTask("t_1")).rejects.toMatchObject({ kind: "invalid_response" });
  });

  it("maps a fetch failure to a network ApiError", async () => {
    const { api } = setup(() => Promise.reject(new TypeError("Failed to fetch")));
    await expect(api.workspaces()).rejects.toMatchObject({ kind: "network", isNetwork: true });
  });

  it("lets aborts through untouched", async () => {
    const { api } = setup(() => Promise.reject(new DOMException("aborted", "AbortError")));
    await expect(api.health()).rejects.toMatchObject({ name: "AbortError" });
  });

  it("calls onUnauthorized on 401 with the token the request carried", async () => {
    const { api, onUnauthorized } = setup(() => jsonResponse({ title: "Unauthorized", status: 401 }, 401));
    await expect(api.devices()).rejects.toBeInstanceOf(ApiError);
    expect(onUnauthorized).toHaveBeenCalledExactlyOnceWith(TOKEN);
  });

  it("reports a 401 for a request sent without a token as such (null), so no credential is dropped for it", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => jsonResponse({ title: "Unauthorized", status: 401 }, 401));
    const onUnauthorized = vi.fn();
    const api = createApiClient({ baseUrl: "http://daemon/", getToken: () => null, fetch, onUnauthorized });
    await expect(api.devices()).rejects.toBeInstanceOf(ApiError);
    expect(new Headers(fetch.mock.calls[0]?.[1]?.headers).has("Authorization")).toBe(false);
    expect(onUnauthorized).toHaveBeenCalledExactlyOnceWith(null);
  });

  it("resumes the event stream with Last-Event-ID", async () => {
    const { api, lastCall } = setup(() => new Response("", { status: 200, headers: { "Content-Type": "text/event-stream" } }));
    await api.openEvents("41", new AbortController().signal);
    expect(lastCall().headers.get(LAST_EVENT_ID_HEADER)).toBe("41");
    expect(lastCall().headers.get("Accept")).toBe("text/event-stream");
    await api.openEvents(null, new AbortController().signal);
    expect(lastCall().headers.has(LAST_EVENT_ID_HEADER)).toBe(false);
  });

  it("uploads a recording as audio/wav to the speech route and validates the result", async () => {
    const { api, lastCall } = setup(() => jsonResponse({ text: "merhaba", language: "tr", durationMs: 900, engine: "whisper-server" }));
    const wav = new Uint8Array([82, 73, 70, 70]);
    const result = await api.transcribe(wav, { language: "tr" });
    const { url, init, headers } = lastCall();
    expect(url).toBe("http://daemon/v1/speech/transcriptions?language=tr");
    expect(init.method).toBe("POST");
    expect(init.body).toBe(wav);
    expect(headers.get("Content-Type")).toBe("audio/wav");
    expect(headers.get("Authorization")).toBe(`Bearer ${TOKEN}`);
    expect(result.text).toBe("merhaba");
  });
});
