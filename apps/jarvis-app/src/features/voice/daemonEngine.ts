import type { TranscriptionQuery, TranscriptionResult } from "@superskill/protocol";
import { ApiError } from "../../shared/api/errors";
import { once, type SpeechEngine } from "./engine";
import { micOwner } from "./micLock";
import type { Capture, Recording } from "./pcmCapture";
import { micErrorCode, speechError } from "./speechErrors";
import { durationMs, encodeWav } from "./wav";

/** Shorter than this is a mis-tap, not speech: nothing is sent. */
export const MIN_RECORDING_MS = 300;

export interface DaemonEngineDeps {
  acquire(): Promise<Capture>;
  release(): void;
  transcribe(wav: Uint8Array<ArrayBuffer>, q: TranscriptionQuery, signal: AbortSignal): Promise<TranscriptionResult>;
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
    start(lang, h) {
      const request = new AbortController();
      let recording: Recording | null = null;
      let held = false;
      let cancelled = false;
      const release = () => {
        if (!held) return;
        held = false;
        deps.release();
        if (micOwner.get() === "dictation") micOwner.set(null);
      };
      const end = once(() => {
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
        })
        .catch((e: unknown) => {
          if (!cancelled) h.onError(speechError(micErrorCode(e)));
          end();
        });

      const send = async (samples: Int16Array) => {
        if (durationMs(samples) < MIN_RECORDING_MS) return;
        h.onTranscribing();
        try {
          const result = await deps.transcribe(encodeWav(samples), { language: speechLanguage(lang) }, request.signal);
          const text = result.text.trim();
          if (text) h.onFinal(text);
          else h.onError(speechError("no-speech"));
        } catch (e) {
          if (request.signal.aborted) return;
          h.onError(speechError("transcription-failed", e instanceof ApiError ? e.message : undefined));
        }
      };

      return {
        stop() {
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
    },
  };
}
