import { useEffect, useRef } from "react";
import { dispatchVoice } from "./voiceMode";

type Signal = "listening" | "transcribing" | null;

/**
 * Reports a mic owner's edges to voice mode: listening, then (for engines that transcribe
 * after release) transcribing, then the end. An unmount while active ends it too.
 */
export function useListeningSignal(listening: boolean, transcribing = false): void {
  const now: Signal = listening ? "listening" : transcribing ? "transcribing" : null;
  const was = useRef<Signal>(null);
  useEffect(() => {
    if (now === was.current) return;
    was.current = now;
    dispatchVoice({ type: now === "listening" ? "listen-start" : now === "transcribing" ? "transcribe-start" : "listen-end" });
  }, [now]);
  useEffect(
    () => () => {
      if (!was.current) return;
      was.current = null;
      dispatchVoice({ type: "listen-end" });
    },
    [],
  );
}
