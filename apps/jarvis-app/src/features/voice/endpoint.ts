/**
 * End of speech from the capture meter: after you have said something, a short silence ends the
 * recording, as the browser's own recognizer does. Without it the daemon engine kept listening
 * until the pill was tapped.
 */
export interface EndpointOptions {
  /** Quiet this long after speech ends the turn. */
  silenceMs: number;
  /** Louder-than-the-room time needed before it counts as speech (a cough or a click is not). */
  minSpeechMs: number;
  /** Nothing said for this long: give up. */
  noSpeechMs: number;
  /** Hard cap on one turn. */
  maxMs: number;
}

export const DEFAULT_ENDPOINT: EndpointOptions = { silenceMs: 1100, minSpeechMs: 250, noSpeechMs: 8000, maxMs: 60_000 };

/** Speech is this far above the room... */
const SPEECH_OVER_ROOM_DB = 12;
/** ...and at least this loud (dBFS), so a near-silent room doesn't make hiss count. */
const SPEECH_MIN_DB = -55;
/** The room follows quieter moments fast and louder ones slowly, never during speech. */
const ROOM_FALL = 0.3;
const ROOM_RISE = 0.02;

export type EndpointStep = "listening" | "end";

export class Endpointer {
  private room = -60;
  private startedAt: number | null = null;
  private lastAt = 0;
  private speechMs = 0;
  private lastSpeechAt = 0;
  private spoke = false;

  constructor(private readonly o: EndpointOptions = DEFAULT_ENDPOINT) {}

  /** True once enough speech was heard that silence may end the turn. */
  get heardSpeech(): boolean {
    return this.spoke;
  }

  /** Feed the meter (dBFS) at time `t` (ms). */
  step(db: number, t: number): EndpointStep {
    if (this.startedAt === null) {
      this.startedAt = t;
      this.lastAt = t;
      this.room = Math.min(this.room, db);
    }
    const dt = Math.max(0, t - this.lastAt);
    this.lastAt = t;
    const speaking = db > Math.max(this.room + SPEECH_OVER_ROOM_DB, SPEECH_MIN_DB);
    if (speaking) {
      this.speechMs += dt;
      this.lastSpeechAt = t;
      if (this.speechMs >= this.o.minSpeechMs) this.spoke = true;
    } else {
      this.room += (db - this.room) * (db < this.room ? ROOM_FALL : ROOM_RISE);
      // Short blips that never became speech don't add up across a long pause.
      if (!this.spoke && t - this.lastSpeechAt > this.o.silenceMs) this.speechMs = 0;
    }
    const elapsed = t - this.startedAt;
    if (elapsed >= this.o.maxMs) return "end";
    if (this.spoke) return t - this.lastSpeechAt >= this.o.silenceMs ? "end" : "listening";
    return elapsed >= this.o.noSpeechMs ? "end" : "listening";
  }
}
