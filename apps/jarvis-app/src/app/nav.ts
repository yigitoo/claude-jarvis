import { BookOpen, Command, LayoutPanelTop, Settings, Zap, type LucideIcon } from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Shown in the phone tab bar. */
  tab: boolean;
}

/** Top-level destinations, in order. */
export const navItems: readonly NavItem[] = [
  { href: "/", label: "Command", icon: Command, tab: true },
  { href: "/artifacts", label: "Artifacts", icon: LayoutPanelTop, tab: true },
  { href: "/actions", label: "Actions", icon: Zap, tab: true },
  { href: "/brain", label: "Brain", icon: BookOpen, tab: true },
  { href: "/settings", label: "Settings", icon: Settings, tab: true },
];

export const isTopLevel = (location: string) => navItems.some((n) => n.href === location);

export const isCurrent = (href: string, location: string) => (href === "/" ? location === "/" : location === href || location.startsWith(`${href}/`));
