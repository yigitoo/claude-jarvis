import { useEffect, useRef, useState } from "react";
import { usePageVisible } from "../../shared/hooks/usePageVisible";
import { isRecognitionSupported } from "./recognition";
import { micOwner } from "./micLock";
import { startWakeSession, type WakeSessionState } from "./wakeSession";
import { micBusyElsewhere, wakePausedByShell } from "./wakeStore";

export type WakeState = "off" | "unsupported" | "paused" | WakeSessionState;

/**
 * Hands-free: keeps a wake session running while enabled, the page is visible, the desktop
 * tray hasn't paused listening and push-to-talk (here or in the desktop pill) isn't using the mic.
 */
export function useWakeWord(enabled: boolean, lang: string, onCommand: (command: string) => void): WakeState {
  const [state, setState] = useState<WakeState>(enabled ? "paused" : "off");
  const owner = micOwner.use();
  const shellPaused = wakePausedByShell.use();
  const busyElsewhere = micBusyElsewhere.use();
  const visible = usePageVisible();
  const onCommandRef = useRef(onCommand);
  onCommandRef.current = onCommand;
  const active = enabled && visible && !shellPaused && !busyElsewhere && owner !== "dictation";

  useEffect(() => {
    if (!enabled) return setState("off");
    if (!isRecognitionSupported()) return setState("unsupported");
    if (!active) return setState("paused");
    return startWakeSession({ lang, onState: setState, onCommand: (c) => onCommandRef.current(c) });
  }, [enabled, active, lang]);

  return state;
}
