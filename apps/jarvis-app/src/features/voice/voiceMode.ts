import { isTerminalTaskStatus } from "@superskill/protocol";
import { createStore } from "../../shared/lib/createStore";
import type { EventHandler } from "../live/types";

/**
 * Voice mode: the arc from "the mic is open" to "Jarvis has answered". It drives the voice
 * pill (in the page, or the desktop app's pill window via the bridge).
 *
 *   off -> listening (dictation or "Jarvis" heard) -> transcribing (released, waiting for text)
 *       -> thinking (a voice task runs) -> replying (the result is spoken) -> done -> off
 *
 * done (the field wipes from the middle) and failed (coral, with a reason) are brief: they
 * settle to off on their own after DONE_HOLD_MS / FAILED_HOLD_MS.
 */
export type VoicePhase = "off" | "listening" | "transcribing" | "thinking" | "replying" | "done" | "failed";

export interface VoiceMode {
  phase: VoicePhase;
  /** The task a thinking pill waits for. */
  taskId: string | null;
  /** Why it failed (failed only). */
  message?: string;
}

export type VoiceEvent =
  | { type: "listen-start" }
  | { type: "transcribe-start" }
  | { type: "listen-end" }
  | { type: "submitted"; taskId: string }
  | { type: "task-done"; taskId: string }
  | { type: "speak-start" }
  | { type: "speak-end" }
  | { type: "fail"; message: string }
  | { type: "settle" }
  | { type: "stop" };

export const VOICE_OFF: VoiceMode = { phase: "off", taskId: null };
const DONE: VoiceMode = { phase: "done", taskId: null };

/** done: one wipe (0.3 s) plus the fade out. failed: long enough to read the reason. */
export const DONE_HOLD_MS = 450;
export const FAILED_HOLD_MS = 1600;

export function reduceVoiceMode(s: VoiceMode, e: VoiceEvent): VoiceMode {
  switch (e.type) {
    case "listen-start":
      return { phase: "listening", taskId: null };
    case "transcribe-start":
      // Also from off: tapping the pill to finish stops voice mode before the recording is sent.
      return s.phase === "listening" || s.phase === "off" ? { phase: "transcribing", taskId: null } : s;
    case "listen-end":
      return s.phase === "listening" || s.phase === "transcribing" ? DONE : s;
    case "submitted":
      return { phase: "thinking", taskId: e.taskId };
    case "task-done":
      return s.phase === "thinking" && s.taskId === e.taskId ? DONE : s;
    case "speak-start":
      return { phase: "replying", taskId: s.taskId };
    case "speak-end":
      return s.phase === "replying" ? DONE : s;
    case "fail":
      return { phase: "failed", taskId: null, message: e.message };
    case "settle":
      return s.phase === "done" || s.phase === "failed" ? VOICE_OFF : s;
    case "stop":
      return VOICE_OFF;
  }
}

export const voiceMode = createStore<VoiceMode>(VOICE_OFF);

let settleTimer: ReturnType<typeof setTimeout> | undefined;

export function dispatchVoice(e: VoiceEvent): void {
  // Jarvis starts talking while a recording is open (a late reply, a slow quick answer): close
  // the mic first, or its own voice is transcribed and sent back as a request.
  if (e.type === "speak-start" && voiceMode.get().phase === "listening") [...abortListeners].forEach((l) => l());
  const next = reduceVoiceMode(voiceMode.get(), e);
  if (next === voiceMode.get()) return;
  voiceMode.set(next);
  clearTimeout(settleTimer);
  const hold = next.phase === "done" ? DONE_HOLD_MS : next.phase === "failed" ? FAILED_HOLD_MS : 0;
  if (hold) settleTimer = setTimeout(() => dispatchVoice({ type: "settle" }), hold);
}

const stopListeners = new Set<() => void>();
const abortListeners = new Set<() => void>();

/** Run `listener` when an open recording must be dropped unsent (Jarvis began speaking). */
export function onVoiceAbort(listener: () => void): () => void {
  abortListeners.add(listener);
  return () => {
    abortListeners.delete(listener);
  };
}

/** Run `listener` when the user stops voice mode (taps the pill). Returns an unsubscribe. */
export function onVoiceStop(listener: () => void): () => void {
  stopListeners.add(listener);
  return () => {
    stopListeners.delete(listener);
  };
}

/** The user tapped the pill: close the mic, silence speech, hide the pill. */
export function stopVoice(): void {
  [...stopListeners].forEach((l) => l());
  dispatchVoice({ type: "stop" });
}

/** A voice task reaching a final state ends the thinking pill (speech, if any, takes over). */
export const voiceModeEventHandler: EventHandler = (e) => {
  if (e.type === "task.updated" && isTerminalTaskStatus(e.task.status)) dispatchVoice({ type: "task-done", taskId: e.task.id });
};
