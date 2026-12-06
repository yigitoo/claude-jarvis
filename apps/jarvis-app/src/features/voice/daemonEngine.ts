import type { TranscriptionQuery, TranscriptionResult } from "@superskill/protocol";
import { ApiError } from "../../shared/api/errors";
import { Endpointer } from "./endpoint";
import { once, type SpeechEngine } from "./engine";
import { micOwner } from "./micLock";
import type { Capture, Recording } from "./pcmCapture";
import { micErrorCode, speechError } from "./speechErrors";
import { durationMs, encodeWav } from "./wav";

/** Shorter than this is a mis-tap, not speech: nothing is sent. */
export const MIN_RECORDING_MS = 300;
/** How often the meter is checked for the end of speech. */
const ENDPOINT_TICK_MS = 50;

export interface DaemonEngineDeps {
  acquire(): Promise<Capture>;
  release(): void;
  transcribe(wav: Uint8Array<ArrayBuffer>, q: TranscriptionQuery, signal: AbortSignal): Promise<TranscriptionResult>;
}

/** Peak below this (of 32767) is a dead input: a quiet room still measures in the hundreds. */
const SILENT_PEAK = 40;

export function isSilent(samples: Int16Array): boolean {
  for (let i = 0; i < samples.length; i++) if (Math.abs(samples[i]!) > SILENT_PEAK) return false;
  return true;
}

/** "tr-TR" -> "tr": whisper takes the language, not the region. */
export const speechLanguage = (lang: string): string => lang.split("-")[0]?.toLowerCase() || "auto";

/**
 * Records 16 kHz PCM from the page's capture graph and sends it, as WAV, to the computer for
 * local transcription when stopped. No partials: the text arrives once, after release.
 */
export function createDaemonEngine(deps: DaemonEngineDeps): SpeechEngine {
  return {
    id: "daemon",
    start(lang, h, options = {}) {
      const request = new AbortController();
      let recording: Recording | null = null;
      let ticker: ReturnType<typeof setInterval> | null = null;
      const stopTicker = () => {
        if (ticker !== null) clearInterval(ticker);
        ticker = null;
      };
      let held = false;
      let cancelled = false;
      const release = () => {
        if (!held) return;
        held = false;
        deps.release();
        if (micOwner.get() === "dictation") micOwner.set(null);
      };
      const end = once(() => {
        stopTicker();
        release();
        h.onEnd();
      });

      micOwner.set("dictation");
      held = true;
      deps
        .acquire()
        .then((capture) => {
          if (cancelled) return end();
          recording = capture.record();
          h.onListening();
          // End of speech: a pause after you have spoken finishes the turn, as the browser's does.
          const endpoint = new Endpointer();
          ticker = setInterval(() => {
            if (endpoint.step(capture.meterDb(), performance.now()) === "end" && (options.autoEnd?.() ?? true)) session.stop();
          }, ENDPOINT_TICK_MS);
        })
        .catch((e: unknown) => {
          if (!cancelled) h.onError(speechError(micErrorCode(e)));
          end();
        });

      const send = async (samples: Int16Array) => {
        if (durationMs(samples) < MIN_RECORDING_MS) {
          return;
        }
        // Nothing said (or a silent input): end the turn quietly, like a too-short one. Hands-free,
        // a turn you didn't speak in is normal, not an error.
        if (isSilent(samples)) return;
        h.onTranscribing();
        try {
          const result = await deps.transcribe(encodeWav(samples), { language: speechLanguage(lang) }, request.signal);
          const text = result.text.trim();
          // Empty: nothing worth saying "didn't catch" about; the turn just ends.
          if (text) h.onFinal(text);
        } catch (e) {
          if (request.signal.aborted) return;
          h.onError(speechError("transcription-failed", e instanceof ApiError ? e.message : undefined));
        }
      };

      const session = {
        stop() {
          stopTicker();
          if (cancelled) return;
          cancelled = true;
          const taken = recording;
          recording = null;
          // Close the mic before the upload: the indicator goes off when you let go.
          release();
          if (!taken) return end();
          void send(taken.stop()).finally(end);
        },
        abort() {
          cancelled = true;
          recording?.cancel();
          recording = null;
          request.abort();
          end();
        },
      };
      return session;
    },
  };
}
