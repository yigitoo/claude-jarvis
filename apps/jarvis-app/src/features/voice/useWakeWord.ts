import { useEffect, useRef, useState } from "react";
import { createRecognition, isRecognitionSupported, readResults, type Recognition } from "./recognition";
import { micOwner } from "./micLock";
import { parseWakeCommand } from "./wakeWord";
import { wakePausedByShell } from "./wakeStore";

export type WakeState = "off" | "unsupported" | "listening" | "heard" | "paused" | "denied";

const RESTART_DELAY_MS = 400;

/**
 * Hands-free: keeps a continuous recognizer running while enabled, the page is visible
 * and push-to-talk isn't using the mic. "Jarvis, <command>" calls onCommand(command).
 */
export function useWakeWord(enabled: boolean, lang: string, onCommand: (command: string) => void): WakeState {
  const [state, setState] = useState<WakeState>(enabled ? "paused" : "off");
  const owner = micOwner.use();
  const shellPaused = wakePausedByShell.use();
  const [visible, setVisible] = useState(() => document.visibilityState === "visible");
  const onCommandRef = useRef(onCommand);
  onCommandRef.current = onCommand;

  useEffect(() => {
    const onVis = () => setVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  const active = enabled && visible && !shellPaused && owner !== "dictation";

  useEffect(() => {
    if (!enabled) return setState("off");
    if (!isRecognitionSupported()) return setState("unsupported");
    if (!active) return setState("paused");

    let rec: Recognition | null = null;
    let stopped = false;
    let restart: ReturnType<typeof setTimeout> | undefined;

    const run = () => {
      rec = createRecognition(lang, true);
      if (!rec) return;
      micOwner.set("wake");
      rec.onstart = () => setState("listening");
      rec.onresult = (e) => {
        for (const text of readResults(e).finals) {
          const command = parseWakeCommand(text);
          if (command === null) continue;
          setState("heard");
          if (command) onCommandRef.current(command);
        }
      };
      rec.onerror = (e) => {
        if (e.error === "not-allowed" || e.error === "service-not-allowed") {
          stopped = true;
          setState("denied");
        }
      };
      // Browsers end continuous sessions on silence; keep it alive while enabled.
      rec.onend = () => {
        if (!stopped) restart = setTimeout(run, RESTART_DELAY_MS);
      };
      rec.start();
    };
    run();
    return () => {
      stopped = true;
      clearTimeout(restart);
      rec?.abort();
      if (micOwner.get() === "wake") micOwner.set(null);
    };
  }, [enabled, active, lang]);

  return state;
}
