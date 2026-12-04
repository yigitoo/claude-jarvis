import { JarvisEventSchema, type JarvisEvent } from "@superskill/protocol";
import { SseParser } from "../../shared/lib/sse";
import { backoffDelay } from "../../shared/lib/backoff";
import type { ApiClient } from "../../shared/api";
import { HTTP_UNAUTHORIZED } from "../../shared/api/errors";

/** No bytes (heartbeats included) for this long means the connection is dead. */
export const STALE_AFTER_MS = 45_000;

export type StreamStatus = "idle" | "connecting" | "live" | "reconnecting" | "unauthorized";

export interface EventStreamOptions {
  client: Pick<ApiClient, "openEvents">;
  onEvent: (e: JarvisEvent) => void;
  onStatus?: (s: StreamStatus) => void;
  /** Called after a reconnect so callers can refetch anything the replay may have missed. */
  onResync?: () => void;
  onUnauthorized?: () => void;
  /** ms without any bytes (heartbeats included) before the connection is considered dead. */
  staleAfterMs?: number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (h: unknown) => void;
}

/** One SSE data payload -> a validated event, or null for anything malformed or unknown. */
function parseEvent(data: string): JarvisEvent | null {
  try {
    const parsed = JarvisEventSchema.safeParse(JSON.parse(data));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** Feed a response body into the parser; `onBytes` fires for every chunk (heartbeats too). */
async function pump(body: NonNullable<Response["body"]>, parser: SseParser, onBytes: () => void): Promise<void> {
  const reader = body.pipeThrough(new TextDecoderStream()).getReader();
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return;
    onBytes();
    parser.push(value);
  }
}

/**
 * GET /v1/events over fetch() streaming with Last-Event-ID resume and jittered backoff.
 * Returns a handle; call start() once and stop() on sign-out/unmount.
 */
export function createEventStream(opts: EventStreamOptions) {
  const setT = opts.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
  const clearT = opts.clearTimer ?? ((h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>));
  const staleAfter = opts.staleAfterMs ?? STALE_AFTER_MS;

  let lastEventId: string | null = null;
  let attempt = 0;
  let serverRetry: number | null = null;
  let controller: AbortController | null = null;
  let retryTimer: unknown = null;
  let staleTimer: unknown = null;
  let stopped = true;
  let everConnected = false;
  let status: StreamStatus = "idle";
  let gen = 0;

  const setStatus = (s: StreamStatus) => {
    if (s !== status) {
      status = s;
      opts.onStatus?.(s);
    }
  };

  const armStale = () => {
    if (staleTimer) clearT(staleTimer);
    staleTimer = setT(() => controller?.abort(new DOMException("stale", "TimeoutError")), staleAfter);
  };

  const scheduleRetry = () => {
    if (stopped) return;
    setStatus("reconnecting");
    const delay = serverRetry ?? backoffDelay(attempt);
    attempt++;
    retryTimer = setT(connect, delay);
  };

  const parserFor = (my: number) =>
    new SseParser({
      onMessage: (m) => {
        if (my !== gen) return;
        if (m.id !== null) lastEventId = m.id;
        const event = parseEvent(m.data);
        if (event) opts.onEvent(event);
      },
      onRetry: (ms) => {
        serverRetry = ms;
      },
    });

  const onConnected = () => {
    const wasReconnect = everConnected;
    everConnected = true;
    attempt = 0;
    setStatus("live");
    if (wasReconnect) opts.onResync?.();
  };

  const onUnauthorized = () => {
    stopped = true;
    setStatus("unauthorized");
    opts.onUnauthorized?.();
  };

  async function connect(): Promise<void> {
    if (stopped) return;
    retryTimer = null;
    const my = ++gen;
    controller = new AbortController();
    setStatus(everConnected ? "reconnecting" : "connecting");
    try {
      const res = await opts.client.openEvents(lastEventId, controller.signal);
      if (stopped || my !== gen) return; // stopped or superseded while connecting
      if (res.status === HTTP_UNAUTHORIZED) return onUnauthorized();
      if (!res.ok || !res.body) throw new Error(`events ${res.status}`);
      onConnected();
      armStale();
      await pump(res.body, parserFor(my), armStale);
    } catch {
      // Network error, abort, or stale timeout: fall through to retry.
    } finally {
      if (my === gen && staleTimer) {
        clearT(staleTimer);
        staleTimer = null;
      }
    }
    if (!stopped && my === gen) scheduleRetry();
  }

  return {
    start() {
      if (!stopped) return;
      stopped = false;
      void connect();
    },
    stop() {
      stopped = true;
      gen++; // late responses and messages from the old connection are ignored
      if (retryTimer) clearT(retryTimer);
      retryTimer = null;
      controller?.abort();
      setStatus("idle");
    },
    /** Reconnect now (e.g. the app came back to the foreground). */
    nudge() {
      if (stopped || status === "live") return;
      if (retryTimer) clearT(retryTimer);
      retryTimer = null;
      attempt = 0;
      controller?.abort();
      void connect();
    },
    get status() {
      return status;
    },
    get lastEventId() {
      return lastEventId;
    },
  };
}
