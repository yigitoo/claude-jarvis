import { cx } from "../lib/cx";

const DOTS = [0, 1, 2, 3, 4, 5, 6, 7, 8] as const;
const COLS = 3;
const STEP_MS = 90;

/**
 * Working indicator: a 3x3 dot-matrix with a diagonal shimmer (the pill's display in
 * miniature) instead of a spinner. Purpose: state. Reduced motion: the grid breathes.
 */
export function Loader({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 12 12" className={cx("jv-loader shrink-0", !/\bsize-/.test(className ?? "") && "size-4", className)} aria-hidden="true">
      {DOTS.map((i) => {
        const x = i % COLS;
        const y = Math.floor(i / COLS);
        return <circle key={i} cx={2 + x * 4} cy={2 + y * 4} r={1.25} fill="currentColor" style={{ animationDelay: `${(x + y) * STEP_MS}ms` }} />;
      })}
    </svg>
  );
}
