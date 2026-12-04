import { useEffect } from "react";
import { useLocation } from "wouter";
import { bridgeCall, desktopBridge } from "../../../shared/lib/desktopShell";
import { usePendingApprovals } from "../../approvals/cache";
import { openApprovalsSheet } from "../../approvals/sheetStore";
import { requestComposerFocus } from "../../composer/focusRequest";
import { wakePausedByShell } from "../../voice/wakeStore";
import { useVoiceBridge } from "./useVoiceBridge";
import { useVoiceCommandBridge } from "./useVoiceCommandBridge";

/** Keeps the tray item and Dock badge in step with the pending approvals count. */
function usePendingBadge() {
  const count = usePendingApprovals().length;
  useEffect(() => bridgeCall((b) => b.setPendingApprovals(count)), [count]);
}

/** Mirrors the tray's "Pause listening" into the wake word, starting from the app's state. */
function useListeningPause() {
  useEffect(() => {
    const bridge = desktopBridge();
    if (!bridge) return;
    bridgeCall(async (b) => wakePausedByShell.set((await b.getState()).listeningPaused));
    return bridge.on("listening", ({ paused }) => wakePausedByShell.set(paused));
  }, []);
}

/** Global shortcut / tray "New command" and "Show approvals". */
function useShellCommands() {
  const [, navigate] = useLocation();
  useEffect(() => {
    const bridge = desktopBridge();
    if (!bridge) return;
    const offCommand = bridge.on("command", () => {
      navigate("/");
      requestComposerFocus();
    });
    const offApprovals = bridge.on("approvals", openApprovalsSheet);
    return () => {
      offCommand();
      offApprovals();
    };
  }, [navigate]);
}

/** Wires the main window to apps/jarvis-desktop. A no-op in a browser or installed PWA. */
export function useDesktopBridge() {
  usePendingBadge();
  useListeningPause();
  useShellCommands();
  useVoiceBridge();
  useVoiceCommandBridge();
}
