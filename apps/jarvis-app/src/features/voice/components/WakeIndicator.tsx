import { AudioLines } from "lucide-react";
import { cx } from "../../../shared/lib/cx";
import { wakeState } from "../wakeStore";

const text = { listening: "Listening for “Jarvis”", heard: "Heard you", paused: "Wake word paused", denied: "Microphone blocked" } as const;

/** While hands-free mode is on: a small waveform, lit with the signal when "Jarvis" is heard. */
export function WakeIndicator() {
  const state = wakeState.use();
  if (state === "off" || state === "unsupported") return null;
  return (
    <span role="status" title={text[state]} className={cx("inline-flex h-8 items-center gap-1.5 rounded-full px-2 text-xs", state === "heard" ? "text-signal-text" : "text-muted")}>
      <AudioLines className={cx("size-4", state === "listening" && "motion-safe:animate-pulse")} aria-hidden="true" />
      <span className="sr-only wide:not-sr-only">{text[state]}</span>
    </span>
  );
}
