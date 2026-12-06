import { useEffect } from "react";
import { openHudSession } from "../../voice/conversation/thread";

/**
 * While `open`, every request made here (typed or spoken) continues one chat; closing the HUD
 * (unmounting the full-screen one, hiding the desktop HUD window) ends it.
 */
export function useHudSession(open = true): void {
  useEffect(() => (open ? openHudSession() : undefined), [open]);
}
