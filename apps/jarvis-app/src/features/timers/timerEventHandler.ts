import { isHudWindow } from "../../shared/lib/desktopShell";
import { isFresh } from "../../shared/lib/freshness";
import { toast } from "../../shared/toast/toast";
import type { EventHandler } from "../live/types";
import { getSettings, speechLang } from "../settings/store";
import { speaker } from "../voice/tts/speaker";

/** Timer ids already said (a reconnect replays recent events). */
const said = new Set<string>();

/**
 * A timer the agent set is due: say its label and show it. The computer also rings (the daemon
 * posts a notification with a sound), so this works whether or not anyone looks at the app.
 */
export const timerEventHandler: EventHandler = (e) => {
  if (e.type !== "timer.fired" || isHudWindow() || !isFresh(e.at) || said.has(e.timerId)) return;
  said.add(e.timerId);
  const tr = /[çğıöşüİ]/i.test(e.label) || speechLang(getSettings()).startsWith("tr");
  toast(tr ? `Süre doldu: ${e.label}` : `Time's up: ${e.label}`, "neutral", { duration: 12_000 });
  void speaker.speak(tr ? `Süre doldu. ${e.label}` : `Time's up. ${e.label}`, tr ? "tr-TR" : "en-US", { explicit: true });
};
