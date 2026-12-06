import { cx } from "../lib/cx";

/**
 * The Jarvis mark: an open ring whose gap holds the signal dot ("listening"). Same geometry as
 * the app icon (scripts/brand.mjs, ring()); the ring takes the text colour. With `live` the dot
 * breathes slowly (static with reduced motion).
 */
const RING = "M82.89 38.03A35 35 0 1 1 59.65 16.36";
const BOLD = "M81.01 38.71A33 33 0 1 1 59.1 18.28";

export function JarvisMark({ className, live, title, bold }: { className?: string; live?: boolean; title?: string; bold?: boolean }) {
  return (
    <svg viewBox="0 0 100 100" className={className} role={title ? "img" : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      <path d={bold ? BOLD : RING} fill="none" stroke="currentColor" strokeWidth={bold ? 12.5 : 10} strokeLinecap="round" />
      <circle cx={bold ? 72.51 : 73.87} cy={bold ? 25.87 : 24.4} r={bold ? 8 : 6.6} fill="var(--signal)" className={cx(live && "jv-breathe")} />
    </svg>
  );
}
