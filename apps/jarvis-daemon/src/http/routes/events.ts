import { EVENT_RING_CAPACITY } from "../../constants.js";
import type { Hono } from "hono";
import { streamSSE, type SSEStreamingApi } from "hono/streaming";
import { LAST_EVENT_ID_HEADER, type JarvisEvent } from "@superskill/protocol";
import type { HttpDeps } from "../deps.js";
import { routeOf } from "../route-table.js";
import type { AppEnv } from "../types.js";

function parseLastEventId(raw: string | undefined): number | null {
  if (raw === undefined || !/^\d{1,15}$/.test(raw.trim())) return null;
  return Number(raw.trim());
}

const frame = (e: JarvisEvent): { id: string; event: string; data: string } => ({ id: String(e.seq), event: e.type, data: JSON.stringify(e) });

/**
 * GET /v1/events: live SSE. `Last-Event-ID` replays buffered events after that seq.
 * Live events are queued while replaying so nothing is lost or reordered.
 */
export function registerEvents(app: Hono<AppEnv>, d: HttpDeps): void {
  const { method, path } = routeOf("events");
  app.on(method, path, (c) => {
    const deviceId = c.get("device").id;
    const userId = c.get("device").userId;
    // Each device hears only its user's events: their tasks, approvals, artifacts and lists.
    const visible = (e: JarvisEvent): boolean => e.type === "heartbeat" || d.canSee(userId, e);
    const lastId = parseLastEventId(c.req.header(LAST_EVENT_ID_HEADER));
    c.header("Cache-Control", "no-store");
    c.header("X-Accel-Buffering", "no");
    return streamSSE(c, async (stream: SSEStreamingApi) => {
      const queue: JarvisEvent[] = [];
      let wake: (() => void) | null = null;
      const notify = (): void => {
        wake?.();
        wake = null;
      };
      const unsubscribe = d.bus.subscribe((e) => {
        queue.push(e);
        // A dead or stalled link: drop it rather than queue forever; the app reconnects and
        // catches up from Last-Event-ID (the bus keeps that many events).
        if (queue.length > EVENT_RING_CAPACITY) return void stream.abort();
        notify();
      });
      const untrack = d.streams.add(deviceId, () => stream.abort());
      const heartbeat = setInterval(() => {
        queue.push(d.bus.heartbeat());
        notify();
      }, d.heartbeatMs);
      stream.onAbort(() => {
        clearInterval(heartbeat);
        unsubscribe();
        untrack();
        notify();
      });
      // An id from before a restart can be ahead of this run's counter; honouring it would skip
      // every new event until the counter caught up. Treat that client as a fresh one.
      const resume = lastId !== null && lastId <= d.bus.lastSeq ? lastId : null;
      let sent = resume ?? d.bus.lastSeq;
      const backlog = resume === null ? [d.bus.heartbeat()] : d.bus.since(resume).events;
      for (const e of backlog) {
        if (!visible(e)) continue;
        await stream.writeSSE(frame(e));
        if (e.type !== "heartbeat") sent = e.seq;
      }
      while (!stream.aborted) {
        const e = queue.shift();
        if (!e) {
          await new Promise<void>((r) => (wake = r));
          continue;
        }
        if (e.type !== "heartbeat" && e.seq <= sent) continue;
        if (e.type !== "heartbeat") sent = e.seq;
        if (!visible(e)) continue;
        await stream.writeSSE(frame(e));
      }
    });
  });
}
