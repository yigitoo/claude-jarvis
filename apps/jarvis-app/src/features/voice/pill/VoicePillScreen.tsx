import { bridgeCall } from "../../../shared/lib/desktopShell";
import { useTransparentPage } from "../../hud/hooks/useTransparentPage";
import { useRemoteVoiceState } from "../../desktop/hooks/useVoiceBridge";
import { VoicePill } from "./VoicePill";

/** Path the desktop app loads in its pill window (moved into the hash by pathRoute.ts). */
export const VOICE_PILL_ROUTE = "/voice";

export const isVoicePillRoute = (): boolean => window.location.hash === `#${VOICE_PILL_ROUTE}`;

/**
 * The desktop app's voice pill window: only the pill, on a transparent page. It needs no
 * pairing or event stream; the state arrives over the bridge and the mic is measured here.
 */
export function VoicePillScreen() {
  useTransparentPage();
  const state = useRemoteVoiceState();
  if (state === "off") return null;
  return (
    <main className="flex h-dvh items-center justify-center">
      <VoicePill mode={state === "speaking" ? "listening" : state} onStop={() => bridgeCall(async (b) => b.setVoiceState?.("off"))} />
    </main>
  );
}
