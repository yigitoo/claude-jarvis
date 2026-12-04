import { hasNativeVoicePill } from "../../../shared/lib/desktopShell";
import { stopVoice, voiceMode } from "../voiceMode";
import { VoicePill } from "./VoicePill";

/**
 * The pill at the top centre of the page while voice mode is on (browser and installed PWA).
 * Only the pill takes taps; the strip around it lets them through. The desktop app shows the
 * pill in its own window instead, so this renders nothing there.
 */
export function VoicePillOverlay() {
  const { phase } = voiceMode.use();
  if (phase === "off" || hasNativeVoicePill()) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-40 flex justify-center pt-[calc(env(safe-area-inset-top)+8px)]">
      <div className="pointer-events-auto">
        <VoicePill mode={phase} onStop={stopVoice} />
      </div>
    </div>
  );
}
