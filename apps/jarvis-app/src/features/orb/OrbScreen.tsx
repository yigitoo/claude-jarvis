import { X } from "lucide-react";
import { bridgeCall } from "../../shared/lib/desktopShell";
import { useRemoteVoiceState } from "../desktop/hooks/useVoiceBridge";
import { HUD_MODE_LABEL } from "../hud/hudState";
import { HudCore } from "../hud/components/HudCore";
import { useTransparentPage } from "../hud/hooks/useTransparentPage";
import { orbMode } from "./orbMode";

/**
 * The desktop app's corner orb window: Jarvis, small and live, while another app is in front.
 * It follows the voice state over the bridge; a click brings Jarvis back, the x puts it away.
 */
export function OrbScreen() {
  useTransparentPage();
  const mode = orbMode(useRemoteVoiceState());
  return (
    <main className="group relative flex h-dvh items-center justify-center select-none">
      <button
        type="button"
        onClick={() => bridgeCall(async (b) => b.hideOrb?.(true))}
        aria-label={`Back to Jarvis (${HUD_MODE_LABEL[mode]})`}
        title="Back to Jarvis"
        className="jv-core-enter relative size-28 rounded-full focus-visible:outline-2 focus-visible:outline-signal"
      >
        <HudCore mode={mode} className="absolute inset-0 size-full" />
      </button>
      <button
        type="button"
        onClick={() => bridgeCall(async (b) => b.hideOrb?.(false))}
        aria-label="Hide"
        title="Hide"
        className="absolute top-2 right-2 inline-flex size-6 items-center justify-center rounded-full bg-[oklch(0.165_0_0)]/90 text-muted opacity-0 ring-1 ring-fg/10 transition-opacity duration-150 group-hover:opacity-100 hover:text-fg focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-signal"
      >
        <X className="size-3.5" strokeWidth={2} aria-hidden="true" />
      </button>
    </main>
  );
}
