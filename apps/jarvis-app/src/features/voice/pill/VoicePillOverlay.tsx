import { hasNativeVoicePill } from "../../../shared/lib/desktopShell";
import { useVoiceHostCount } from "../voiceHost";
import { stopVoice, voiceMode } from "../voiceMode";
import { VoiceStage } from "./VoiceStage";

/**
 * The pill on screens without a composer (the composer hosts it otherwise): floating at the
 * bottom centre, where the dock would be, so it never covers a header. The desktop app shows
 * the pill in its own window instead, so this renders nothing there.
 */
export function VoicePillOverlay() {
  const { phase, message } = voiceMode.use();
  const hosts = useVoiceHostCount();
  if (phase === "off" || hasNativeVoicePill() || hosts > 0) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center pb-[calc(env(safe-area-inset-bottom)+12px)]">
      <div className="pointer-events-auto">
        <VoiceStage mode={phase} message={message} onStop={stopVoice} />
      </div>
    </div>
  );
}
