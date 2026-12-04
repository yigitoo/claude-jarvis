import { describe, expect, it, vi } from "vitest";
import type { JarvisEvent } from "@superskill/protocol";
import { event, task } from "../../test/fixtures";
import { createEventStream, type StreamStatus } from "./stream";

const frame = (id: number, e: JarvisEvent) => `id: ${id}\ndata: ${JSON.stringify(e)}\n\n`;

/** A response whose body yields the given chunks, then closes. */
function sse(chunks: string[]): Response {
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      for (const chunk of chunks) c.enqueue(new TextEncoder().encode(chunk));
      c.close();
    },
  });
  return new Response(body, { status: 200, headers: { "Content-Type": "text/event-stream" } });
}

function harness(responses: (() => Response)[]) {
  const openEvents = vi.fn(async (_lastId: string | null, _signal: AbortSignal) => (responses.shift() ?? (() => new Response(null, { status: 503 })))());
  const timers: (() => void)[] = [];
  const events: JarvisEvent[] = [];
  const statuses: StreamStatus[] = [];
  const onResync = vi.fn();
  const onUnauthorized = vi.fn();
  const stream = createEventStream({
    client: { openEvents },
    onEvent: (e) => events.push(e),
    onStatus: (s) => statuses.push(s),
    onResync,
    onUnauthorized,
    setTimer: (fn) => timers.push(fn),
    clearTimer: () => undefined,
  });
  const settle = () => new Promise((r) => setTimeout(r, 10));
  /** Run the scheduled reconnect (ignoring stale-timeout timers, which only abort). */
  const fireRetry = async () => {
    timers.splice(0).forEach((t) => t());
    await settle();
  };
  return { stream, openEvents, events, statuses, onResync, onUnauthorized, settle, fireRetry };
}

describe("createEventStream", () => {
  const e1 = event({ type: "task.updated", task: task() });
  const e2 = event({ type: "task.text", taskId: "t_1", text: "hi" });

  it("delivers valid events, skips malformed ones, and resumes with Last-Event-ID", async () => {
    const h = harness([() => sse([frame(1, e1), "data: {not json}\n\n", 'data: {"type":"nope"}\n\n']), () => sse([frame(2, e2)])]);
    h.stream.start();
    await h.settle();
    expect(h.events).toEqual([e1]);
    expect(h.statuses).toEqual(["connecting", "live", "reconnecting"]);

    await h.fireRetry();
    expect(h.openEvents.mock.calls[1]?.[0]).toBe("1");
    expect(h.events).toEqual([e1, e2]);
    expect(h.onResync).toHaveBeenCalledOnce();
  });

  it("stops for good on 401", async () => {
    const h = harness([() => new Response(null, { status: 401 })]);
    h.stream.start();
    await h.settle();
    expect(h.stream.status).toBe("unauthorized");
    expect(h.onUnauthorized).toHaveBeenCalledOnce();
    await h.fireRetry();
    expect(h.openEvents).toHaveBeenCalledOnce();
  });

  it("does not reconnect after stop()", async () => {
    const h = harness([() => sse([])]);
    h.stream.start();
    h.stream.stop();
    await h.fireRetry();
    expect(h.stream.status).toBe("idle");
    expect(h.openEvents.mock.calls.length).toBeLessThanOrEqual(1);
  });
});
