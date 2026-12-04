import { useEffect } from "react";
import { desktopBridge } from "../../../shared/lib/desktopShell";
import { requestComposerFocus } from "../../composer/focusRequest";
import { useVoiceBridge } from "./useVoiceBridge";

/** Each time the desktop app shows the HUD, put the cursor in its composer; its mic drives the pill too. */
export function useHudBridge() {
  useEffect(() => desktopBridge()?.on("hud-shown", requestComposerFocus), []);
  useVoiceBridge();
}
