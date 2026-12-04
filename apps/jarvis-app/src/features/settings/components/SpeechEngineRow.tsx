import type { SpeechEngineId as LocalEngineId, SpeechStatus } from "@superskill/protocol";
import { cx } from "../../../shared/lib/cx";
import { selectEngine, type SpeechEngineId } from "../../voice/engine";
import { isCaptureSupported } from "../../voice/pcmCapture";
import { isRecognitionSupported } from "../../voice/recognition";
import { useSpeechStatus } from "../../voice/useSpeechEngine";

interface Summary {
  engine: string;
  detail: string;
  ready: boolean;
}

/** How Settings names each of the computer's speech-to-text engines. */
const LOCAL_ENGINE_LABEL: Record<LocalEngineId, string> = {
  "whisper-server": "whisper.cpp",
  hex: "Hex",
  parakeet: "Parakeet unified (English)",
};

/** What Settings says about the engine dictation uses and the computer's own speech-to-text. */
export function summarizeSpeech(id: SpeechEngineId | null, status: SpeechStatus | undefined): Summary {
  const local = LOCAL_ENGINE_LABEL[status?.engine ?? "whisper-server"];
  if (id === "daemon") return { engine: `On your computer · ${local}`, detail: "Ready. Audio stays on your computer.", ready: true };
  const why = status ? (status.hint ?? (status.enabled ? "Speech-to-text on your computer isn't ready yet." : "Speech-to-text on your computer is off.")) : "Couldn't reach speech-to-text on your computer.";
  if (id === "web-speech") return { engine: "This browser", detail: `${why} Until then the browser's recognizer is used, which may send audio to its vendor.`, ready: true };
  return { engine: "Not available", detail: `${why} Typing still works.`, ready: false };
}

export function SpeechEngineRow() {
  const status = useSpeechStatus();
  const id = selectEngine({ status: status.data, capture: isCaptureSupported(), webSpeech: isRecognitionSupported() });
  const s = summarizeSpeech(id, status.data);
  return (
    <div className="flex min-h-14 items-center justify-between gap-4 py-2">
      <div className="min-w-0">
        <p className="text-sm font-medium">Speech engine</p>
        <p className="text-sm text-muted">{status.isPending ? "Checking your computer..." : s.detail}</p>
      </div>
      <span className="inline-flex shrink-0 items-center gap-1.5 text-sm">
        <span aria-hidden="true" className={cx("size-1.5 rounded-full", s.ready ? "bg-muted" : "bg-ochre")} />
        {s.engine}
      </span>
    </div>
  );
}
