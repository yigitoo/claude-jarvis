import { useQuery } from "@tanstack/react-query";
import { api } from "../../shared/api";
import { queryKeys } from "../../shared/api/queryKeys";
import { noteHeardLanguage } from "./conversation/thread";
import { createDaemonEngine } from "./daemonEngine";
import { selectEngine, type SpeechEngine } from "./engine";
import { acquireCapture, isCaptureSupported, releaseCapture } from "./pcmCapture";
import { isRecognitionSupported } from "./recognition";
import { webSpeechEngine } from "./webSpeechEngine";
import { getSettings } from "../settings/store";

const STATUS_STALE_MS = 30_000;

const daemonEngine = createDaemonEngine({ acquire: acquireCapture, release: releaseCapture, transcribe: (wav, q, signal) =>
    // "Device" language is a guess (a Mac set to English, spoken to in Turkish): let the computer
    // detect it, so an English-only model never mangles another language. A language you pick is sent as is.
    api.transcribe(wav, getSettings().voiceLang === "auto" ? { ...q, language: "auto" } : q, signal).then((r) => {
      // The reply is spoken in the language the question was heard in.
      noteHeardLanguage(r.language);
      return r;
    }),
});

/** GET /v1/speech/status; an older daemon without it (404) just means "not ready". */
export const useSpeechStatus = () =>
  useQuery({ queryKey: queryKeys.speechStatus, queryFn: ({ signal }) => api.speechStatus(signal), staleTime: STATUS_STALE_MS, retry: false });

/** The engine dictation uses now: local transcription on the computer when ready, else Web Speech. */
export function useSpeechEngine(): SpeechEngine | null {
  const status = useSpeechStatus();
  const id = selectEngine({ status: status.data, capture: isCaptureSupported(), webSpeech: isRecognitionSupported() });
  return id === "daemon" ? daemonEngine : id === "web-speech" ? webSpeechEngine : null;
}
