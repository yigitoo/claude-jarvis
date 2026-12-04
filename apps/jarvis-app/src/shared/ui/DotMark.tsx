import { cx } from "../lib/cx";

/**
 * The Jarvis mark: a lowercase "j" set on a 7x7 dot-matrix, like the voice pill's display.
 * The tittle is the signal dot; with `live` it breathes slowly (static with reduced motion).
 */
const GLYPH = [
  "....o..",
  ".......",
  "...##..",
  "....#..",
  "....#..",
  ".#..#..",
  "..##...",
] as const;
const SIZE = 7;
const PITCH = 10;
const R = 3.4;

export function DotMark({ className, live, title }: { className?: string; live?: boolean; title?: string }) {
  return (
    <svg
      viewBox={`0 0 ${SIZE * PITCH} ${SIZE * PITCH}`}
      className={className}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      {GLYPH.flatMap((row, y) =>
        [...row].map((cell, x) => (
          <circle
            key={`${x}-${y}`}
            cx={x * PITCH + PITCH / 2}
            cy={y * PITCH + PITCH / 2}
            r={R}
            className={cx(cell === "o" && live && "jv-breathe")}
            fill={cell === "#" ? "var(--dot-on)" : cell === "o" ? "var(--signal)" : "var(--dot-off)"}
          />
        )),
      )}
    </svg>
  );
}
