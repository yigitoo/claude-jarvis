import { bridgeCall, desktopBridge } from "../../shared/lib/desktopShell";
import { isFresh } from "../../shared/lib/freshness";
import type { EventHandler } from "../live/types";

/** "Run: open -a WhatsApp", "Run: open https://…", or the agent driving Chrome to a page. */
export function opensSomethingElse(tool: string, summary: string): boolean {
  if (tool === "mcp__claude-in-chrome__navigate" || tool === "mcp__claude-in-chrome__tabs_create_mcp") return true;
  return tool === "Bash" && /^Run: (open( -[a-zA-Z]+)* +(-a\b|"?https?:|"?\/Applications\/)|start ""|xdg-open\b)/.test(summary);
}

/**
 * Main window: when a task opens another app or a page, that app comes to the front and Jarvis
 * stays live as the corner orb (desktop app only).
 */
export const orbHandler: EventHandler = (e) => {
  if (e.type !== "task.tool" || desktopBridge()?.window !== "main" || !isFresh(e.at)) return;
  if (opensSomethingElse(e.tool, e.summary)) bridgeCall(async (b) => b.showOrb?.());
};
