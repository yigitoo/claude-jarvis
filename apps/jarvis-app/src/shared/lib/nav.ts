import { Archive, BookOpen, FolderClosed, Hand, MessageCircle, Settings, Zap, type LucideIcon } from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

/** The four top-level places: the phone's floating bar and the top of the desktop sidebar. */
export const navItems: readonly NavItem[] = [
  { href: "/", label: "Chat", icon: MessageCircle },
  { href: "/projects", label: "Projects", icon: FolderClosed },
  { href: "/artifacts", label: "Artifacts", icon: Archive },
  { href: "/brain", label: "Brain", icon: BookOpen },
];

/** Reached from the drawer, the sidebar footer and the command palette. */
export const secondaryNavItems: readonly NavItem[] = [
  { href: "/actions", label: "Actions", icon: Zap },
  { href: "/gestures", label: "Gestures", icon: Hand },
  { href: "/settings", label: "Settings", icon: Settings },
];

export const isTopLevel = (location: string) => navItems.some((n) => n.href === location);

export const isCurrent = (href: string, location: string) => (href === "/" ? location === "/" : location === href || location.startsWith(`${href}/`));
