import { Link, useLocation } from "wouter";
import { navItems } from "./nav";
import { isCurrent } from "./nav";

/** Desktop: icon links in the sidebar header (Command is the sidebar itself). */
export function SidebarNav() {
  const [location] = useLocation();
  return (
    <>
      {navItems
        .filter((n) => n.href !== "/")
        .map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            aria-label={label}
            title={label}
            aria-current={isCurrent(href, location) ? "page" : undefined}
            className="pressable hidden size-8 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-fg aria-[current=page]:bg-surface-2 aria-[current=page]:text-fg wide:inline-flex"
          >
            <Icon className="size-4" strokeWidth={1.75} aria-hidden="true" />
          </Link>
        ))}
    </>
  );
}
