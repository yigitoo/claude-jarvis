import { Ban, CirclePlus, Search, ShieldAlert, type LucideIcon } from "lucide-react";
import type { AppActionId } from "@superskill/protocol";
import { openApprovalsSheet } from "../approvals/sheetStore";
import { openPalette } from "../palette/paletteStore";
import { stopVoice } from "../voice/voiceMode";

/** What a gesture can do inside the app itself, without an action on the computer. */
export const appActions: Record<AppActionId, { label: string; icon: LucideIcon; run: (navigate: (to: string) => void) => void }> = {
  app_stop: { label: "Stop Jarvis talking", icon: Ban, run: () => stopVoice() },
  app_new_chat: { label: "New chat", icon: CirclePlus, run: (navigate) => navigate("/") },
  app_search: { label: "Open search", icon: Search, run: () => openPalette() },
  app_approvals: { label: "Show approvals", icon: ShieldAlert, run: () => openApprovalsSheet() },
};
