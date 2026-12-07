import { BookOpen, CalendarClock, CircleDot, Code2, Database, FolderClosed, LibraryBig, Mail, MessageCircle, Settings, Shapes, Users, Zap, type LucideIcon } from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

/** The four top-level places: the phone's floating bar and the top of the desktop sidebar. */
export const navItems: readonly NavItem[] = [
  { href: "/", label: "Chat", icon: MessageCircle },
  { href: "/projects", label: "Projects", icon: FolderClosed },
  { href: "/artifacts", label: "Artifacts", icon: Shapes },
  { href: "/settings/memory", label: "Memory", icon: BookOpen },
];

/** Reached from the drawer, the sidebar footer and the command palette. */
export const secondaryNavItems: readonly NavItem[] = [
  { href: "/library", label: "Library", icon: LibraryBig },
  { href: "/hub", label: "Hub", icon: Users },
  { href: "/code", label: "Code", icon: Code2 },
  { href: "/databases", label: "Databases", icon: Database },
  { href: "/issues", label: "Issues", icon: CircleDot },
  { href: "/scheduled", label: "Scheduled", icon: CalendarClock },
  { href: "/email", label: "Email", icon: Mail },
  { href: "/actions", label: "Actions", icon: Zap },
  { href: "/settings", label: "Settings", icon: Settings },
];

/** The sidebar's places, under New chat and Search (Settings sits at the bottom). */
export const sidebarItems: readonly NavItem[] = [...navItems.slice(1), ...secondaryNavItems.filter((n) => n.href !== "/settings")];

/** The sidebar split into the pinned places and the ones under "More", both in sidebar order. */
export function splitSidebar(pinned: readonly string[]): { pinned: NavItem[]; more: NavItem[] } {
  const keep = new Set(pinned);
  return { pinned: sidebarItems.filter((n) => keep.has(n.href)), more: sidebarItems.filter((n) => !keep.has(n.href)) };
}

export const isTopLevel = (location: string) => navItems.some((n) => n.href === location);

export const isCurrent = (href: string, location: string) => (href === "/" ? location === "/" : location === href || location.startsWith(`${href}/`));
