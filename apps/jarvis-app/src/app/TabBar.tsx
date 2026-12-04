import { Link, useLocation } from "wouter";
import { cx } from "../shared/lib/cx";
import { isCurrent, navItems } from "./nav";

/** Phone navigation: the five top-level places, thumb-reachable. */
export function TabBar() {
  const [location] = useLocation();
  return (
    <nav aria-label="Main" className="safe-bottom shrink-0 border-t border-line bg-bg wide:hidden">
      <ul className="grid grid-cols-5">
        {navItems
          .filter((n) => n.tab)
          .map(({ href, label, icon: Icon }) => {
            const current = isCurrent(href, location);
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={current ? "page" : undefined}
                  className={cx("pressable flex h-14 flex-col items-center justify-center gap-0.5 text-xs", current ? "text-fg" : "text-muted")}
                >
                  <Icon className="size-5" strokeWidth={current ? 2 : 1.75} aria-hidden="true" />
                  {label}
                </Link>
              </li>
            );
          })}
      </ul>
    </nav>
  );
}
