import { bridgeCall, type VoiceState } from "../../../shared/lib/desktopShell";
import { useTransparentPage } from "../../hud/hooks/useTransparentPage";
import { useRemoteVoiceState } from "../../desktop/hooks/useVoiceBridge";
import { VoicePill, type PillMode } from "./VoicePill";

/** Path the desktop app loads in its pill window (moved into the hash by pathRoute.ts). */
export const VOICE_PILL_ROUTE = "/voice";

export const isVoicePillRoute = (): boolean => window.location.hash === `#${VOICE_PILL_ROUTE}`;

/** The bridge's states as pill modes; "speaking" looks like listening (the mic is measured here). */
const pillMode = (state: Exclude<VoiceState, "off">): PillMode => (state === "speaking" ? "listening" : state);

/**
 * The desktop app's voice pill window: only the compact pill, on a transparent page. It needs
 * no pairing or event stream; the state arrives over the bridge and the mic is measured here.
 */
export function VoicePillScreen() {
  useTransparentPage();
  const state = useRemoteVoiceState();
  if (state === "off") return null;
  return (
    <main className="flex h-dvh items-center justify-center">
      <VoicePill mode={pillMode(state)} size="compact" onStop={() => bridgeCall(async (b) => b.setVoiceState?.("off"))} />
    </main>
  );
}
