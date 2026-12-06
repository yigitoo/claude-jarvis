import type { VoiceState } from "../../shared/lib/desktopShell";
import type { HudMode } from "../hud/hudState";

/** The voice state the other windows report, as the core's mode. */
export function orbMode(state: VoiceState): HudMode {
  switch (state) {
    case "listening":
      return "listening";
    case "transcribing":
    case "thinking":
      return "thinking";
    case "replying":
    case "speaking":
      return "speaking";
    case "failed":
      return "failed";
    default:
      return "armed";
  }
}

/** Path the desktop app loads in its corner orb window (moved into the hash by pathRoute.ts). */
export const ORB_ROUTE = "/orb";

export const isOrbRoute = (): boolean => window.location.hash === `#${ORB_ROUTE}`;
