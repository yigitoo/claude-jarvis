import { Link, useLocation } from "wouter";
import { cx } from "../shared/lib/cx";
import { isCurrent, navItems } from "../shared/lib/nav";

/** Phone: the four places in a floating pill; the current one sits in a softer inner pill. */
export function BottomNav() {
  const [location] = useLocation();
  return (
    <nav aria-label="Main" className="shrink-0 px-4 pt-1 pb-[calc(0.5rem+env(safe-area-inset-bottom))] wide:hidden">
      <ul className="mx-auto grid max-w-[400px] grid-cols-4 gap-1 rounded-xl bg-surface p-1.5 shadow-float">
        {navItems.map(({ href, label, icon: Icon }) => {
          const current = isCurrent(href, location);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={current ? "page" : undefined}
                className={cx(
                  "pressable flex h-13 flex-col items-center justify-center gap-0.5 rounded-lg text-micro tracking-normal",
                  current ? "bg-surface-3 font-medium text-fg" : "text-muted hover:text-fg",
                )}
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
