/** The Jarvis mark: a lowercase "j" whose dot is the accent - the signal. */
export function Mark({ className, title }: { className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={className} role={title ? "img" : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      <rect width="512" height="512" rx="116" fill="var(--primary)" />
      <path d="M320 214 V318 A68 68 0 0 1 184 318" fill="none" stroke="var(--primary-fg)" strokeWidth="56" strokeLinecap="round" />
      <circle cx="320" cy="128" r="34" fill="var(--signal)" />
    </svg>
  );
}
