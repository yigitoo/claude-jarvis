import { useEffect } from "react";
import { desktopBridge } from "../../../shared/lib/desktopShell";
import { requestComposerFocus } from "../../composer/focusRequest";

/** Each time the desktop app shows the HUD, put the cursor in its composer. */
export function useHudBridge() {
  useEffect(() => desktopBridge()?.on("hud-shown", requestComposerFocus), []);
}
