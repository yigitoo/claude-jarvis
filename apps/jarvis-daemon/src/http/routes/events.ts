import type { Hono } from "hono";
import { streamSSE, type SSEStreamingApi } from "hono/streaming";
import type { JarvisEvent } from "@superskill/protocol";
import type { HttpDeps } from "../deps.js";
import { routeOf } from "../route-table.js";
import type { AppEnv } from "../types.js";

const LAST_EVENT_ID_HEADER = "last-event-id";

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
      let sent = lastId ?? d.bus.lastSeq;
      const backlog = lastId === null ? [d.bus.heartbeat()] : d.bus.since(lastId).events;
      for (const e of backlog) {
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
        await stream.writeSSE(frame(e));
      }
    });
  });
}
