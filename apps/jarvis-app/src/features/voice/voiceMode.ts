import { isTerminalTaskStatus } from "@superskill/protocol";
import { createStore } from "../../shared/lib/createStore";
import type { EventHandler } from "../live/types";

/**
 * Voice mode: the arc from "the mic is open" to "Jarvis has answered". It drives the voice
 * pill (in the page, or the desktop app's pill window via the bridge).
 *
 *   off -> listening (dictation or "Jarvis" heard) -> thinking (a voice task runs)
 *       -> replying (the result is spoken) -> off
 */
export type VoicePhase = "off" | "listening" | "thinking" | "replying";

export interface VoiceMode {
  phase: VoicePhase;
  /** The task a thinking pill waits for. */
  taskId: string | null;
}

export type VoiceEvent =
  | { type: "listen-start" }
  | { type: "listen-end" }
  | { type: "submitted"; taskId: string }
  | { type: "task-done"; taskId: string }
  | { type: "speak-start" }
  | { type: "speak-end" }
  | { type: "stop" };

export const VOICE_OFF: VoiceMode = { phase: "off", taskId: null };

export function reduceVoiceMode(s: VoiceMode, e: VoiceEvent): VoiceMode {
  switch (e.type) {
    case "listen-start":
      return { phase: "listening", taskId: null };
    case "listen-end":
      return s.phase === "listening" ? VOICE_OFF : s;
    case "submitted":
      return { phase: "thinking", taskId: e.taskId };
    case "task-done":
      return s.phase === "thinking" && s.taskId === e.taskId ? VOICE_OFF : s;
    case "speak-start":
      return { phase: "replying", taskId: s.taskId };
    case "speak-end":
      return s.phase === "replying" ? VOICE_OFF : s;
    case "stop":
      return VOICE_OFF;
  }
}

export const voiceMode = createStore<VoiceMode>(VOICE_OFF);

export function dispatchVoice(e: VoiceEvent): void {
  const next = reduceVoiceMode(voiceMode.get(), e);
  if (next !== voiceMode.get()) voiceMode.set(next);
}

const stopListeners = new Set<() => void>();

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
