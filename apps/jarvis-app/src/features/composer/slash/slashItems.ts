import { Hand, Mic, Plus, Radar, Search, ShieldAlert, Eraser, type LucideIcon } from "lucide-react";
import type { AgentId, AgentInfo, AgentSkill, TaskMode } from "@superskill/protocol";
import { navItems, secondaryNavItems } from "../../../shared/lib/nav";
import { modeHint, modeIcon, modeLabel } from "../../tasks/labels";
import { openFullHud } from "../../hud/fullscreen";

/** What a Jarvis command can do from the composer. */
export interface SlashContext {
  navigate: (to: string) => void;
  openSearch: () => void;
  openApprovals: () => void;
  setMode: (mode: TaskMode) => void;
  setAgent: (agent: AgentId) => void;
  talk: () => void;
  clear: () => void;
}

export type SlashItem =
  | { type: "jarvis"; name: string; description: string; icon: LucideIcon; run: (ctx: SlashContext) => void }
  | { type: "agent"; name: string; description: string; kind: AgentSkill["kind"]; source: AgentSkill["source"] };

const MODES: TaskMode[] = ["ask", "plan", "build", "full"];

/** Jarvis's own commands: run in the app, never sent to the agent. */
export function jarvisCommands(agents: readonly AgentInfo[]): SlashItem[] {
  const pages = [...navItems.slice(1), ...secondaryNavItems, { href: "/gestures", label: "Gestures", icon: Hand }].map(
    (n): SlashItem => ({ type: "jarvis", name: n.label.toLowerCase(), description: `Open ${n.label}`, icon: n.icon, run: (c) => c.navigate(n.href) }),
  );
  return [
    { type: "jarvis", name: "new", description: "Start a new chat", icon: Plus, run: (c) => c.navigate("/") },
    { type: "jarvis", name: "search", description: "Search chats, actions and pages", icon: Search, run: (c) => c.openSearch() },
    { type: "jarvis", name: "approvals", description: "Show what is waiting for your OK", icon: ShieldAlert, run: (c) => c.openApprovals() },
    { type: "jarvis", name: "talk", description: "Talk to Jarvis", icon: Mic, run: (c) => c.talk() },
    { type: "jarvis", name: "hud", description: "Open the full-screen HUD", icon: Radar, run: (c) => openFullHud(c.navigate) },
    ...MODES.map((m): SlashItem => ({ type: "jarvis", name: m, description: `${modeLabel[m]} mode. ${modeHint[m]}`, icon: modeIcon[m], run: (c) => c.setMode(m) })),
    ...agents
      .filter((a) => a.available)
      .map((a): SlashItem => ({ type: "jarvis", name: `agent:${a.id}`, description: `Use ${a.name} for new chats`, icon: Plus, run: (c) => c.setAgent(a.id) })),
    ...pages,
    { type: "jarvis", name: "clear", description: "Clear this message", icon: Eraser, run: (c) => c.clear() },
  ];
}

/** The word being typed after "/", or null when the menu should stay closed (args, newlines). */
export function slashQuery(text: string): string | null {
  const m = /^\/([^\s/]*)$/.exec(text);
  return m ? m[1]!.toLowerCase() : null;
}

const MAX_SHOWN = 60;

/**
 * Matches for the query: name prefix first, then a name that contains it, then the description.
 * Within a rank Jarvis's own commands come before the agent's, then alphabetical.
 */
export function filterSlash(items: readonly SlashItem[], query: string): SlashItem[] {
  const q = query.toLowerCase();
  const rank = (i: SlashItem) => {
    const name = i.name.toLowerCase();
    if (!q || name.startsWith(q)) return 0;
    if (name.includes(q)) return 1;
    if (i.description.toLowerCase().includes(q)) return 2;
    return -1;
  };
  return items
    .map((item, order) => ({ item, order, r: rank(item) }))
    .filter((x) => x.r >= 0)
    .sort((a, b) => a.r - b.r || (a.item.type === b.item.type ? 0 : a.item.type === "jarvis" ? -1 : 1) || (a.item.type === "jarvis" ? a.order - b.order : a.item.name.localeCompare(b.item.name)))
    .slice(0, MAX_SHOWN)
    .map((x) => x.item);
}
