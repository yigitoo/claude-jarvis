import { loudness } from "../pill/autoLevel";
import { setOutputMeter } from "./outputMeter";

/**
 * Speaker output for Kokoro's WAVs. Web Audio first: it plays a decoded buffer through an
 * AnalyserNode, so the pill's scope follows the real voice. Where there is no AudioContext the
 * WAV plays in an <audio> element (no meter).
 *
 * iOS Safari only lets audio start from a user gesture: primeAudio() runs on the push-to-talk
 * press, creates and resumes the context and plays one silent sample, and speaks an empty
 * utterance once so speechSynthesis is unlocked too. The reply then plays later, unprompted.
 */
type AudioContextCtor = typeof AudioContext;

let context: AudioContext | null = null;
let analyser: AnalyserNode | null = null;
let speechPrimed = false;

/** Allowance past a buffer's own length before a playback that never reports "ended" is given up. */
const END_GRACE_MS = 1500;
const ANALYSER_SIZE = 1024;

function contextCtor(): AudioContextCtor | null {
  if (typeof window === "undefined") return null;
  return window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioContextCtor }).webkitAudioContext ?? null;
}

function audioContext(): AudioContext | null {
  if (context) return context;
  const Ctor = contextCtor();
  if (!Ctor) return null;
  try {
    context = new Ctor();
  } catch {
    return null;
  }
  return context;
}

/** Call inside a user gesture (the push-to-talk press): unlocks Web Audio and speechSynthesis. */
export function primeAudio(): void {
  const ctx = audioContext();
  if (ctx) {
    if (ctx.state !== "running") void ctx.resume().catch(() => undefined);
    try {
      const src = ctx.createBufferSource();
      src.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      src.connect(ctx.destination);
      src.start(0);
    } catch {
      // Nothing to unlock.
    }
  }
  if (!speechPrimed && typeof speechSynthesis !== "undefined" && typeof SpeechSynthesisUtterance !== "undefined") {
    speechPrimed = true;
    const u = new SpeechSynthesisUtterance(" ");
    u.volume = 0;
    speechSynthesis.speak(u);
  }
}

function meterOf(node: AnalyserNode): () => number {
  const data = new Float32Array(node.fftSize);
  return () => {
    node.getFloatTimeDomainData(data);
    let sum = 0;
    for (const v of data) sum += v * v;
    return loudness(Math.sqrt(sum / data.length));
  };
}

async function playWithElement(bytes: ArrayBuffer, signal: AbortSignal): Promise<void> {
  const url = URL.createObjectURL(new Blob([bytes], { type: "audio/wav" }));
  const el = new Audio(url);
  try {
    await new Promise<void>((resolve, reject) => {
      const done = () => resolve();
      el.onended = done;
      el.onerror = () => reject(new Error("audio element failed"));
      signal.addEventListener("abort", () => {
        el.pause();
        done();
      }, { once: true });
      el.play().catch(reject);
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Plays one WAV to the end (or until the signal aborts). Rejects when it can't play at all. */
export async function playWav(bytes: ArrayBuffer, signal: AbortSignal): Promise<void> {
  const ctx = audioContext();
  if (!ctx) return playWithElement(bytes, signal);
  if (ctx.state !== "running") await ctx.resume().catch(() => undefined);
  // Still locked (iOS without a gesture): let the caller fall back to speechSynthesis.
  if (ctx.state !== "running") throw new Error("audio is locked");
  const buffer = await ctx.decodeAudioData(bytes.slice(0));
  if (signal.aborted) return;
  if (!analyser) {
    analyser = ctx.createAnalyser();
    analyser.fftSize = ANALYSER_SIZE;
    analyser.connect(ctx.destination);
  }
  const node = analyser;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.connect(node);
  await new Promise<void>((resolve) => {
    let watchdog: ReturnType<typeof setTimeout> | undefined;
    const finish = () => {
      clearTimeout(watchdog);
      signal.removeEventListener("abort", abort);
      src.onended = null;
      setOutputMeter(null);
      resolve();
    };
    const abort = () => {
      try {
        src.stop();
      } catch {
        // Not started or already stopped.
      }
      finish();
    };
    src.onended = finish;
    signal.addEventListener("abort", abort, { once: true });
    watchdog = setTimeout(finish, buffer.duration * 1000 + END_GRACE_MS);
    setOutputMeter(meterOf(node));
    src.start();
  });
}
