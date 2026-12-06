import { normalizeSpoken } from "../../shared/lib/text";
import { createRecognition, createResultReader, type Recognition } from "./recognition";
import { micOwner } from "./micLock";
import { parseWakeCommand } from "./wakeWord";
import { isStopCommand } from "./stopWords";
import { echoGuard, type EchoGuard } from "./echoGuard";
import { speaker } from "./tts/speaker";

export type WakeSessionState = "listening" | "heard" | "denied";

/** First restart after the browser ends the recognizer on silence. */
export const RESTART_DELAY_MS = 400;
/** Restarts that keep failing at once (no mic, network, a busy recognizer) back off up to this. */
export const MAX_RESTART_DELAY_MS = 15_000;
/** A recognizer that ends sooner than this without hearing anything counts as a failed start. */
const QUICK_END_MS = 1500;
/** The same command heard again within this window is one command (re-sent or repeated results). */
export const REPEAT_WINDOW_MS = 3000;
/** After the name alone ("Jarvis." ... "run the tests"), the next sentence within this is the command. */
export const FOLLOW_UP_WINDOW_MS = 8000;
/** After a command, "heard" shows this long before the pill hands over to the task. */
export const COMMAND_SETTLE_MS = 600;
const PERMISSION_ERRORS = new Set(["not-allowed", "service-not-allowed"]);

export interface WakeSessionOptions {
  lang: string;
  onState: (state: WakeSessionState) => void;
  onCommand: (command: string) => void;
  /** Injected in tests; the app's speaker and echo guard otherwise. */
  guard?: EchoGuard;
  speech?: { readonly speaking: boolean; cancel(): void };
  now?: () => number;
}

/**
 * A continuous recognizer that restarts itself when the browser ends it on silence, until
 * stopped or denied. "Jarvis, <command>" calls onCommand. Returns stop().
 *
 * It keeps listening while Jarvis talks (so "sus" / "stop" can interrupt it), but anything that
 * matches what Jarvis is saying is its own voice coming back through the mic and is ignored, and
 * each command is taken once.
 */
export function startWakeSession({ lang, onState, onCommand, guard = echoGuard, speech = speaker, now = () => Date.now() }: WakeSessionOptions): () => void {
  let rec: Recognition | null = null;
  let stopped = false;
  let restart: ReturnType<typeof setTimeout> | undefined;
  let failures = 0;
  let last: { command: string; at: number } | null = null;
  /** When the name was said on its own: the next sentence until then is the command. */
  let armedUntil = 0;
  /** Brings the pill back down after "heard": the recognizer keeps running, so onstart won't. */
  let settle: ReturnType<typeof setTimeout> | undefined;
  const heard = (ms: number) => {
    onState("heard");
    clearTimeout(settle);
    settle = setTimeout(() => {
      if (!stopped) onState("listening");
    }, ms);
  };

  const isRepeat = (command: string): boolean => {
    const key = normalizeSpoken(command);
    const at = now();
    const repeat = last !== null && last.command === key && at - last.at < REPEAT_WINDOW_MS;
    last = { command: key, at };
    return repeat;
  };

  const onFinal = (text: string) => {
    // Jarvis reading its reply aloud: a sentence that starts with its name is not a request.
    if (guard.isEcho(text)) return;
    const parsed = parseWakeCommand(text);
    const armed = now() < armedUntil;
    // "Jarvis." then a pause then the request: the request needs no name of its own.
    const command = parsed ?? (armed ? text.trim().replace(/^[\s,.:;!?-]+/, "") : null);
    if (command === null) return;
    // A real command while Jarvis talks barges in, before the command may speak its own answer
    // (a quick answer or a mode confirmation must not be cut off by a later cancel).
    if (speech.speaking) speech.cancel();
    if (!command) {
      armedUntil = now() + FOLLOW_UP_WINDOW_MS;
      heard(FOLLOW_UP_WINDOW_MS);
      return;
    }
    armedUntil = 0;
    if (isRepeat(command)) return;
    onCommand(command);
    // The command is on its way (voice mode moves to thinking): stop showing "listening".
    heard(COMMAND_SETTLE_MS);
  };

  const schedule = () => {
    if (stopped) return;
    clearTimeout(restart);
    // The first failure retries at the usual pace; each further one waits twice as long.
    const delay = Math.min(RESTART_DELAY_MS * 2 ** Math.max(0, failures - 1), MAX_RESTART_DELAY_MS);
    restart = setTimeout(run, delay);
  };

  const run = () => {
    if (stopped) return;
    const r = createRecognition(lang, true);
    if (!r) return;
    rec = r;
    const read = createResultReader();
    const startedAt = now();
    let heardAnything = false;
    micOwner.set("wake");
    // A restart inside the follow-up window ("Jarvis." ... pause) keeps showing "heard".
    r.onstart = () => {
      if (now() >= armedUntil) onState("listening");
    };
    r.onresult = (e) => {
      if (stopped || rec !== r) return;
      heardAnything = true;
      failures = 0;
      const { finals, interim } = read(e);
      // Barge-in: "sus" / "stop" while Jarvis talks silences it, with or without its name. Not
      // when the stop word is in the reply itself ("Tamam, ..."): that is Jarvis hearing itself.
      if (speech.speaking && [...finals, interim].some((t) => isStopCommand(t) && !guard.isEcho(t))) {
        speech.cancel();
        return;
      }
      finals.filter(Boolean).forEach(onFinal);
    };
    r.onerror = (e) => {
      if (!PERMISSION_ERRORS.has(e.error)) return;
      stopped = true;
      onState("denied");
    };
    r.onend = () => {
      if (rec !== r) return;
      rec = null;
      if (stopped) return;
      // Ending at once over and over (no mic, offline, recognizer busy) must not spin every 400 ms.
      if (!heardAnything && now() - startedAt < QUICK_END_MS) failures += 1;
      else failures = 0;
      schedule();
    };
    try {
      r.start();
    } catch {
      // Already started elsewhere, or the browser refused: try again later instead of dying.
      rec = null;
      failures += 1;
      schedule();
    }
  };

  run();
  return () => {
    stopped = true;
    clearTimeout(restart);
    clearTimeout(settle);
    const r = rec;
    rec = null;
    if (r) {
      r.onresult = r.onerror = r.onend = r.onstart = null;
      r.abort();
    }
    if (micOwner.get() === "wake") micOwner.set(null);
  };
}
