import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "../../shared/api";
import { credentials } from "../../shared/auth/credentials";
import { createEventStream, type StreamStatus } from "./stream";
import { StreamStatusContext } from "./StreamStatusContext";
import type { EventHandler, ResyncHandler } from "./types";
import { notifyReconnected } from "./reconnected";

/** Owns the single GET /v1/events connection and fans events out to feature handlers. */
export function LiveProvider({
  handlers,
  onResync,
  children,
}: {
  handlers: readonly EventHandler[];
  onResync: readonly ResyncHandler[];
  children: ReactNode;
}) {
  const qc = useQueryClient();
  const [status, setStatus] = useState<StreamStatus>("idle");
  const handlersRef = useRef({ handlers, onResync });
  handlersRef.current = { handlers, onResync };

  useEffect(() => {
    const token = credentials.get()?.token ?? null;
    let last: StreamStatus = "idle";
    const stream = createEventStream({
      client: api,
      onStatus: (s) => {
        // Back from connecting/reconnecting: whatever waited for the hub (an unsent message) goes now.
        if (s === "live" && last !== "live" && last !== "idle") notifyReconnected();
        last = s;
        setStatus(s);
      },
      onUnauthorized: () => credentials.rejected(token),
      onEvent: (event) => {
        const ctx = { qc, deviceId: credentials.get()?.deviceId ?? null };
        for (const handle of handlersRef.current.handlers) handle(event, ctx);
      },
      onResync: () => handlersRef.current.onResync.forEach((h) => h(qc)),
    });
    stream.start();
    const nudge = () => {
      if (document.visibilityState === "visible") stream.nudge();
    };
    document.addEventListener("visibilitychange", nudge);
    window.addEventListener("online", nudge);
    return () => {
      stream.stop();
      document.removeEventListener("visibilitychange", nudge);
      window.removeEventListener("online", nudge);
    };
  }, [qc]);

  return <StreamStatusContext.Provider value={status}>{children}</StreamStatusContext.Provider>;
}
