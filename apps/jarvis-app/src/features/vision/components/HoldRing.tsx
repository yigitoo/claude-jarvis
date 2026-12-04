const R = 20;
const CIRC = 2 * Math.PI * R;

/** Progress ring for "hold the pose". Purpose: state. */
export function HoldRing({ progress, label }: { progress: number; label: string }) {
  return (
    <svg viewBox="0 0 48 48" className="size-12" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
      <circle cx="24" cy="24" r={R} fill="none" stroke="var(--border)" strokeWidth="3" />
      <circle
        cx="24"
        cy="24"
        r={R}
        fill="none"
        stroke="var(--accent)"
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray={CIRC}
        strokeDashoffset={CIRC * (1 - progress)}
        transform="rotate(-90 24 24)"
      />
    </svg>
  );
}
