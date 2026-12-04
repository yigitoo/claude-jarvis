import { createRecognition, readResults, type Recognition } from "./recognition";
import { micOwner } from "./micLock";
import { parseWakeCommand } from "./wakeWord";

export type WakeSessionState = "listening" | "heard" | "denied";

const RESTART_DELAY_MS = 400;
const PERMISSION_ERRORS = new Set(["not-allowed", "service-not-allowed"]);

export interface WakeSessionOptions {
  lang: string;
  onState: (state: WakeSessionState) => void;
  onCommand: (command: string) => void;
}

/**
 * A continuous recognizer that restarts itself when the browser ends it on silence, until
 * stopped or denied. "Jarvis, <command>" calls onCommand. Returns stop().
 */
export function startWakeSession({ lang, onState, onCommand }: WakeSessionOptions): () => void {
  let rec: Recognition | null = null;
  let stopped = false;
  let restart: ReturnType<typeof setTimeout> | undefined;

  const onFinal = (text: string) => {
    const command = parseWakeCommand(text);
    if (command === null) return;
    onState("heard");
    if (command) onCommand(command);
  };

  const run = () => {
    rec = createRecognition(lang, true);
    if (!rec) return;
    micOwner.set("wake");
    rec.onstart = () => onState("listening");
    rec.onresult = (e) => readResults(e).finals.forEach(onFinal);
    rec.onerror = (e) => {
      if (!PERMISSION_ERRORS.has(e.error)) return;
      stopped = true;
      onState("denied");
    };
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
}
