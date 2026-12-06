import type { ReactNode } from "react";

export const field = "w-full rounded-md bg-surface-2 px-3 py-2.5 text-sm text-fg outline-none ring-1 ring-transparent placeholder:text-subtle focus:ring-focus aria-invalid:ring-danger/70 pointer-fine:py-2";

/** A labelled form field; `error` replaces the hint in danger text (mark the input aria-invalid too). */
export function Field({ label, hint, children, error }: { label: string; hint?: ReactNode; children: ReactNode; error?: string | null }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-xs font-medium text-muted">{label}</span>
      {children}
      {error ? <span className="text-xs text-danger-text">{error}</span> : hint ? <span className="text-xs text-subtle">{hint}</span> : null}
    </label>
  );
}

/** "a@x.com, b@y.com; c@z.com" -> addresses (empty parts dropped). */
export const splitAddresses = (s: string): string[] => s.split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean);
