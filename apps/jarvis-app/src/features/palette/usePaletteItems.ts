import { useLocation } from "wouter";
import { ShieldAlert, type LucideIcon } from "lucide-react";
import { navItems, secondaryNavItems } from "../../shared/lib/nav";
import { useActions } from "../actions/hooks/useActions";
import { useTriggerAction } from "../actions/hooks/useTriggerAction";
import { actionIcon, distinctPhrase } from "../actions/labels";
import { openApprovalsSheet } from "../approvals/sheetStore";

export interface PaletteItem {
  id: string;
  group: "Actions" | "Go to";
  label: string;
  hint?: string;
  icon: LucideIcon;
  keywords: string;
  run: () => void;
}

const matches = (item: PaletteItem, q: string) => !q || `${item.label} ${item.keywords}`.toLowerCase().includes(q.toLowerCase());

/** Computer actions first (they do something), then places. Filtered by the query. */
export function usePaletteItems(query: string): PaletteItem[] {
  const { data: actions } = useActions();
  const { trigger } = useTriggerAction();
  const [, navigate] = useLocation();
  const runnable: PaletteItem[] = (actions ?? []).map((a) => ({
    id: a.id,
    group: "Actions",
    label: a.name,
    hint: distinctPhrase(a) ? `“${distinctPhrase(a)}”` : undefined,
    icon: actionIcon[a.kind],
    keywords: a.phrases.join(" "),
    run: () => trigger(a, "tap"),
  }));
  const places: PaletteItem[] = [...navItems, ...secondaryNavItems].map((n) => ({
    id: n.href,
    group: "Go to",
    label: n.label,
    icon: n.icon,
    keywords: n.href,
    run: () => navigate(n.href),
  }));
  places.push({ id: "approvals", group: "Go to", label: "Approvals", icon: ShieldAlert, keywords: "permissions requests", run: openApprovalsSheet });
  return [...runnable, ...places].filter((i) => matches(i, query.trim()));
}
