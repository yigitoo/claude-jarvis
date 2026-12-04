import { bridgeCall, type VoiceState } from "../../../shared/lib/desktopShell";
import { useTransparentPage } from "../../hud/hooks/useTransparentPage";
import { useRemoteVoiceState } from "../../desktop/hooks/useVoiceBridge";
import { VoicePill, type PillMode } from "./VoicePill";
import { useTalkKey } from "./useTalkKey";

/** Path the desktop app loads in its pill window (moved into the hash by pathRoute.ts). */
export const VOICE_PILL_ROUTE = "/voice";

export const isVoicePillRoute = (): boolean => window.location.hash === `#${VOICE_PILL_ROUTE}`;

/** The bridge's states as pill modes; "speaking" looks like listening (the mic is measured here). */
const pillMode = (state: Exclude<VoiceState, "off">): PillMode => (state === "speaking" ? "listening" : state);

/**
 * The desktop app's voice pill window: only the compact pill, on a transparent page. It needs
 * no event stream; the state arrives over the bridge and the mic is measured here. It also
 * records for the desktop talk key (useTalkKey), with the pairing the other windows share.
 */
export function VoicePillScreen() {
  useTransparentPage();
  const state = useRemoteVoiceState();
  const talk = useTalkKey(state);
  if (state === "off") return null;
  // A tap finishes a talk-key recording (like letting go); otherwise it ends voice mode.
  const onStop = () => (talk?.active() ? talk.stop() : bridgeCall(async (b) => b.setVoiceState?.("off")));
  return (
    <main className="flex h-dvh items-center justify-center">
      <VoicePill mode={pillMode(state)} size="compact" onStop={onStop} />
    </main>
  );
}
