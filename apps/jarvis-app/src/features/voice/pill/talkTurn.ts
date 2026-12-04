import type { VoiceState } from "../../../shared/lib/desktopShell";
import type { SpeechEngine, SpeechSession } from "../engine";
import { speechError } from "../speechErrors";
import { FAILED_HOLD_MS } from "../voiceMode";

/** After the hand-off, the main window takes the pill over within this time, or it failed. */
export const HANDOFF_TIMEOUT_MS = 10_000;

export interface TalkTurnDeps {
  /** The current speech engine (engine.ts), or null if this window has none. */
  engine(): SpeechEngine | null;
  lang(): string;
  /** The pill state as the desktop app reports it (voice-state events). */
  state(): VoiceState;
  /** bridge.setVoiceState: what this window shows while it owns the turn. */
  report(state: VoiceState): void;
  /** bridge.submitVoiceCommand: the main window runs the text as a spoken request. */
  submit(text: string): Promise<void>;
  setTimer(run: () => void, ms: number): () => void;
}

export interface TalkTurns {
  /** Talk key pressed: record (the desktop app already shows "listening"). */
  start(): void;
  /** Talk key released, or the pill tapped: transcribe and hand the text off. */
  stop(): void;
  /** True while a recording is open. */
  active(): boolean;
  dispose(): void;
}

/**
 * The pill window's side of the desktop talk key (apps/jarvis-desktop talk.rs). It records with
 * the same speech engine as dictation (daemonEngine: the page's capture graph, local
 * transcription), shows "transcribing" after release, then hands the text to the main window,
 * which owns the rest of the turn (task, thinking, spoken reply). The pill window has no event
 * stream of its own, so it never sends a task.
 *
 * While it owns the turn it reports "failed" (then "off") or "off" (nothing was said). It never
 * reports anything after the hand-off: an "off" from the pill always hides it.
 */
export function createTalkTurns(deps: TalkTurnDeps): TalkTurns {
  let session: SpeechSession | null = null;
  let turn = 0;
  let cancelTimer: () => void = () => undefined;

  const later = (ms: number, run: () => void) => {
    cancelTimer();
    cancelTimer = deps.setTimer(run, ms);
  };

  const fail = (id: number, message: string) => {
    if (id !== turn) return;
    console.warn("Jarvis talk key:", message);
    deps.report("failed");
    later(FAILED_HOLD_MS, () => {
      if (id === turn && deps.state() === "failed") deps.report("off");
    });
  };

  const handOff = (id: number, text: string) => {
    deps
      .submit(text)
      .then(() =>
        later(HANDOFF_TIMEOUT_MS, () => {
          // Nobody took it (the main window is not on a paired page): don't hang.
          if (id === turn && deps.state() === "transcribing") fail(id, "the main window did not take the command");
        }),
      )
      .catch((e: unknown) => fail(id, e instanceof Error ? e.message : String(e)));
  };

  return {
    start() {
      // A new turn first, so the replaced session's late end reports nothing.
      const id = ++turn;
      session?.abort();
      session = null;
      cancelTimer();
      const engine = deps.engine();
      if (!engine) return fail(id, speechError("service-not-allowed").message);
      const finals: string[] = [];
      let failed = false;
      let ended = false;
      let live: SpeechSession | null = null;
      live = engine.start(deps.lang(), {
        onListening: () => undefined,
        onPartial: () => undefined,
        onFinal: (text) => finals.push(text),
        onTranscribing: () => id === turn && deps.report("transcribing"),
        onError: (e) => {
          failed = true;
          fail(id, e.message);
        },
        onEnd: () => {
          ended = true;
          if (live && session === live) session = null;
          if (id !== turn || failed) return;
          const text = finals.join(" ").trim();
          // Too short to be speech (a mis-tap): nothing to send, the pill just goes.
          if (!text) return deps.report("off");
          handOff(id, text);
        },
      });
      // onEnd may already have run (the mic was refused synchronously).
      if (!ended) session = live;
    },
    stop() {
      session?.stop();
    },
    active: () => session !== null,
    dispose() {
      turn++;
      cancelTimer();
      session?.abort();
      session = null;
    },
  };
}
