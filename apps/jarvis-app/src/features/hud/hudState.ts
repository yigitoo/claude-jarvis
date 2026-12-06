import type { VoicePhase } from "../voice/voiceMode";
import type { WakeState } from "../voice/useWakeWord";

/** What the HUD's status strip and core show: the voice arc, or what the wake word is doing. */
export type HudMode = "standby" | "armed" | "listening" | "thinking" | "speaking" | "failed";

export function hudMode(phase: VoicePhase, wake: WakeState): HudMode {
  switch (phase) {
    case "listening":
      return "listening";
    case "transcribing":
    case "thinking":
      return "thinking";
    case "replying":
      return "speaking";
    case "failed":
      return "failed";
    case "done":
    case "off":
      // "Jarvis" was just heard: the command is being caught.
      if (wake === "heard") return "listening";
      return wake === "listening" ? "armed" : "standby";
  }
}

export const HUD_MODE_LABEL: Record<HudMode, string> = {
  standby: "Standing by",
  armed: "Waiting for “Jarvis”",
  listening: "Listening",
  thinking: "Thinking",
  speaking: "Speaking",
  failed: "Voice stopped",
};

/** The microphone is open for the wake word or a command (the strip's MIC ON / OFF). */
export const micOpen = (phase: VoicePhase, wake: WakeState): boolean => phase === "listening" || wake === "listening" || wake === "heard";

const UNITS = ["B", "KB", "MB", "GB", "TB"] as const;

/** 17179869184 -> "16 GB", 512000000000 -> "477 GB": one decimal below 10 of a unit. */
export function bytes(n: number): string {
  let v = Math.max(0, n);
  let u = 0;
  while (v >= 1024 && u < UNITS.length - 1) {
    v /= 1024;
    u += 1;
  }
  const s = v >= 10 || u === 0 ? Math.round(v).toString() : (Math.round(v * 10) / 10).toString();
  return `${s} ${UNITS[u]}`;
}

/** 93784 -> "1d 2h", 7260 -> "2h 1m", 59 -> "0m". */
export function uptime(sec: number): string {
  const d = Math.floor(sec / 86_400);
  const h = Math.floor((sec % 86_400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}
