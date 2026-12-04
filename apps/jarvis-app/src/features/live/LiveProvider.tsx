import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { JarvisEvent } from "@superskill/protocol";
import { api } from "./api";
import { credentials } from "./auth";
import { createEventStream, type StreamStatus } from "./stream";
import { applyEvent, dispatchApprovals, keys } from "./queries";
import { getSettings, speechLang } from "./settings";
import { markdownToSpeech } from "./markdown";
import { speak, vibrate } from "./speech";

const StatusCtx = createContext<StreamStatus>("idle");
export const useStreamStatus = () => useContext(StatusCtx);

/** Owns the single GET /v1/events connection and folds events into the Query cache. */
export function LiveProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [status, setStatus] = useState<StreamStatus>("idle");
  const deviceId = credentials.get()?.deviceId;
  const deviceRef = useRef(deviceId);
  deviceRef.current = deviceId;

  useEffect(() => {
    const onEvent = (e: JarvisEvent) => {
      applyEvent(qc, e);
      const s = getSettings();
      if (e.type === "approval.requested" && e.approval.status === "pending" && s.haptics) {
        vibrate(e.approval.risk === "high" ? [60, 80, 60] : 20);
      }
      if (
        e.type === "task.updated" &&
        e.task.status === "succeeded" &&
        e.task.result &&
        s.speakResults &&
        e.task.createdBy === deviceRef.current &&
        Date.now() - Date.parse(e.at) < 30_000 // not a replayed old event
      ) {
        speak(markdownToSpeech(e.task.result), speechLang(s));
      }
    };
    const stream = createEventStream({
      client: api,
      onEvent,
      onStatus: setStatus,
      onUnauthorized: () => credentials.clear(),
      onResync: () => {
        void qc.invalidateQueries({ queryKey: keys.approvals });
        void qc.invalidateQueries({ queryKey: ["tasks"] });
        void qc.invalidateQueries({ queryKey: ["task"] });
      },
    });
    stream.start();
    const onVisible = () => {
      if (document.visibilityState === "visible") stream.nudge();
    };
    const onOnline = () => stream.nudge();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    // Approvals expire client-side too, so the countdown never lies.
    const tick = setInterval(() => dispatchApprovals(qc, { type: "expire", now: Date.now() }), 1000);
    return () => {
      stream.stop();
      clearInterval(tick);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
    };
  }, [qc]);

  return <StatusCtx.Provider value={status}>{children}</StatusCtx.Provider>;
}

/** Re-render every `ms` (for countdowns and relative times). */
export function useNow(ms = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}
