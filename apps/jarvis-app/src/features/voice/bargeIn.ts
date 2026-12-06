import { useEffect } from "react";
import { echoGuard } from "./echoGuard";
import { createRecognition, createResultReader, isRecognitionSupported } from "./recognition";
import { micOwner } from "./micLock";
import { isStopCommand } from "./stopWords";
import { stopSpeaking } from "./speech";
import { voiceMode } from "./voiceMode";

const MAX_RESTARTS = 5;

/**
 * Barge-in: while Jarvis talks, "sus", "dur", "shut up" or "stop" silences it at once. Interim
 * results count, so it stops while you are still saying it. Escape stops it too. When the wake
 * word session already owns the microphone, that session checks for stop words instead (only
 * one recognizer can run at a time).
 */
export function useBargeIn(lang: string): void {
  const replying = voiceMode.use().phase === "replying";
  const owner = micOwner.use();

  useEffect(() => {
    if (!replying) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector("dialog[open]")) stopSpeaking();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [replying]);

  useEffect(() => {
    if (!replying || owner !== null || !isRecognitionSupported()) return;
    const rec = createRecognition(lang, true);
    if (!rec) return;
    let done = false;
    let closed = false;
    let restarts = 0;
    const read = createResultReader();
    rec.onresult = (e) => {
      const { finals, interim } = read(e);
      // A stop word Jarvis itself is saying ("Tamam, ...") comes back through the mic: not a stop.
      if (!done && [...finals, interim].some((t) => isStopCommand(t) && !echoGuard.isEcho(t))) {
        done = true;
        stopSpeaking();
      }
    };
    rec.onerror = () => {};
    // Browsers end a continuous recognizer after a while: keep listening for the rest of a long
    // reply (a few times at most, so a recognizer that keeps failing does not spin).
    rec.onend = () => {
      if (closed || done || restarts >= MAX_RESTARTS) return;
      restarts++;
      try {
        rec.start();
      } catch {
        /* busy or gone: barge-in by voice ends here, Escape still works */
      }
    };
    try {
      rec.start();
    } catch {
      return;
    }
    return () => {
      closed = true;
      rec.onresult = rec.onerror = rec.onend = null;
      rec.abort();
    };
  }, [replying, owner, lang]);
}
