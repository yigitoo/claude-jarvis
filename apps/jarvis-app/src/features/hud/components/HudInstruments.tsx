import type { ReactNode } from "react";
import { cx } from "../../../shared/lib/cx";

/** A panel heading in the HUD's instrument voice: mono, spaced capitals, with an optional value. */
export function HudLabel({ children, value, className }: { children: ReactNode; value?: ReactNode; className?: string }) {
  return (
    <div className={cx("flex items-baseline justify-between gap-3", className)}>
      <h2 className="micro-label text-subtle">{children}</h2>
      {value !== undefined ? <span className="font-mono text-xs text-muted tabular-nums">{value}</span> : null}
    </div>
  );
}

const TAU = Math.PI * 2;

/**
 * A round dial: 60 fine ticks, a hairline track, and an ember arc for `share` (0-1). The middle
 * holds whatever is passed in (a time, a percentage).
 */
export function Dial({ share, children, label, size = 132, className }: { share: number | null; children?: ReactNode; label: string; size?: number; className?: string }) {
  const r = 40;
  const c = TAU * r;
  const s = share === null ? 0 : Math.min(1, Math.max(0, share));
  return (
    <div role="img" aria-label={label} className={cx("relative grid place-items-center", className)} style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 size-full -rotate-90" aria-hidden="true">
        {Array.from({ length: 60 }, (_, i) => {
          const a = (i / 60) * TAU;
          const long = i % 5 === 0;
          const r1 = long ? 45.5 : 46.5;
          return (
            <line
              key={i}
              x1={50 + Math.cos(a) * r1}
              y1={50 + Math.sin(a) * r1}
              x2={50 + Math.cos(a) * 48.5}
              y2={50 + Math.sin(a) * 48.5}
              stroke="currentColor"
              strokeWidth={long ? 0.7 : 0.4}
              className={long ? "text-fg/35" : "text-fg/15"}
            />
          );
        })}
        <circle cx="50" cy="50" r={r} fill="none" stroke="currentColor" strokeWidth="1.2" className="text-fg/10" />
        {share !== null ? (
          <circle
            cx="50"
            cy="50"
            r={r}
            fill="none"
            stroke="var(--signal)"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeDasharray={`${c * s} ${c}`}
            className="transition-[stroke-dasharray] duration-700 ease-out motion-reduce:transition-none"
          />
        ) : null}
      </svg>
      <div className="relative flex flex-col items-center leading-none">{children}</div>
    </div>
  );
}

/** A labelled hairline bar for a share (memory, disk, battery). */
export function Meter({ label, share, detail }: { label: string; share: number | null; detail: string }) {
  const pct = share === null ? null : Math.round(Math.min(1, Math.max(0, share)) * 100);
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="micro-label text-muted">{label}</span>
        <span className="font-mono text-xs text-fg tabular-nums">{pct === null ? "—" : `${pct}%`}</span>
      </div>
      <div
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct ?? undefined}
        aria-valuetext={pct === null ? "Unavailable" : `${pct}%, ${detail}`}
        className="h-[3px] overflow-hidden rounded-full bg-fg/10"
      >
        <div className="h-full rounded-full bg-signal transition-[width] duration-700 ease-out motion-reduce:transition-none" style={{ width: `${pct ?? 0}%` }} />
      </div>
      <span className="font-mono text-[11px] text-subtle tabular-nums">{detail}</span>
    </div>
  );
}

/** A HUD panel: no frame, just space; its rows carry the hairlines (concept C). */
export function Bracketed({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cx("relative", className)}>{children}</section>;
}
