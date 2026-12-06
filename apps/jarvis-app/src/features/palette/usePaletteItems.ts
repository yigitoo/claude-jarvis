import { useLocation } from "wouter";
import { CirclePlus, Hand, Keyboard, Radar, ShieldAlert, type LucideIcon } from "lucide-react";
import { openShortcuts } from "../shortcuts/ShortcutsSheet";
import type { Task } from "@superskill/protocol";
import { navItems, secondaryNavItems } from "../../shared/lib/nav";
import { useActions } from "../actions/hooks/useActions";
import { useTriggerAction } from "../actions/hooks/useTriggerAction";
import { actionIcon, distinctPhrase } from "../actions/labels";
import { openApprovalsSheet } from "../approvals/sheetStore";
import { useWorkspaces } from "../computer/hooks/useComputer";
import { projectIcon } from "../projects/icons";
import { useAllRecentTasks } from "../tasks/hooks/useTasks";
import { groupThreads, newestTurn } from "../tasks/threads";
import { isActive, statusLabel } from "../tasks/labels";
import { openFullHud } from "../hud/fullscreen";

export type PaletteTab = "all" | "conversations" | "actions" | "pages";
export type PaletteGroup = "Needs attention" | "Recent" | "Actions" | "Go to";

export interface PaletteItem {
  id: string;
  group: PaletteGroup;
  tab: Exclude<PaletteTab, "all">;
  label: string;
  /** After the label, muted: the project, or the phrase that triggers an action. */
  context?: string;
  /** Trailing, small: a state or a time. */
  meta?: string;
  /** A dot on the icon: "signal" running or waiting, "danger" failed. */
  dot?: "signal" | "danger";
  icon: LucideIcon;
  keywords: string;
  run: () => void;
}

const attention = (t: Task) => t.status === "waiting_approval" || t.status === "running" || t.status === "queued";

/** Everything Cmd+K can reach. cmdk does the filtering; this only builds the list. */
export function usePaletteItems(): PaletteItem[] {
  const { data: actions } = useActions();
  const { trigger } = useTriggerAction();
  const [, navigate] = useLocation();
  const recent = useAllRecentTasks();
  const workspaces = useWorkspaces().data ?? [];
  const ws = new Map(workspaces.map((w) => [w.id, w]));

  // One entry per chat, as in the sidebar: the chat's name, opening its newest turn; every turn's prompt is searchable.
  const conversations: PaletteItem[] = groupThreads((recent.data?.items ?? []).filter((t) => !t.archivedAt)).map((th) => {
    const turns = [th.root, ...th.children];
    const t = newestTurn(th);
    const w = ws.get(t.workspaceId);
    const busy = attention(t);
    return {
      id: `task:${th.root.id}`,
      group: busy ? "Needs attention" : "Recent",
      tab: "conversations",
      label: th.root.title,
      context: w?.name,
      meta: t.status === "succeeded" ? undefined : statusLabel[t.status],
      dot: t.status === "failed" ? "danger" : isActive(t.status) ? "signal" : undefined,
      icon: projectIcon(w?.icon),
      keywords: `${w?.name ?? ""} ${turns.map((x) => x.prompt.slice(0, 200)).join(" ").slice(0, 600)}`,
      run: () => navigate(`/t/${t.id}`),
    };
  });

  const runnable: PaletteItem[] = [
    { id: "new-chat", group: "Actions", tab: "actions", label: "New chat", icon: CirclePlus, keywords: "new task chat start yeni sohbet", run: () => navigate("/") },
    { id: "shortcuts", group: "Actions", tab: "actions", label: "Keyboard shortcuts", icon: Keyboard, keywords: "keys hotkeys help kısayollar", run: () => setTimeout(openShortcuts, 0) },
    { id: "full-hud", group: "Actions", tab: "actions", label: "Full-screen HUD", icon: Radar, keywords: "hud full screen cinematic dashboard tam ekran", run: () => openFullHud(navigate) },
    ...(actions ?? []).map<PaletteItem>((a) => ({
      id: `action:${a.id}`,
      group: "Actions",
      tab: "actions",
      label: a.name,
      context: distinctPhrase(a) ? `“${distinctPhrase(a)}”` : undefined,
      icon: actionIcon[a.kind],
      keywords: a.phrases.join(" "),
      run: () => trigger(a, "tap"),
    })),
  ];

  const places: PaletteItem[] = [...navItems, ...secondaryNavItems]
    .filter((n, i, all) => all.findIndex((m) => m.href === n.href) === i)
    .map((n) => ({ id: `go:${n.href}`, group: "Go to", tab: "pages", label: n.label, icon: n.icon, keywords: n.href, run: () => navigate(n.href) }));
  places.push({ id: "go:/gestures", group: "Go to", tab: "pages", label: "Gestures", icon: Hand, keywords: "hand camera settings", run: () => navigate("/gestures") });
  places.push({ id: "go:approvals", group: "Go to", tab: "pages", label: "Approvals", icon: ShieldAlert, keywords: "permissions requests", run: openApprovalsSheet });

  return [...conversations, ...runnable, ...places];
}
