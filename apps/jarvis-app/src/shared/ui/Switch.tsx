import { useId } from "react";
import { cx } from "../lib/cx";

export function Switch({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  description?: string;
}) {
  const id = useId();
  return (
    <div className="flex min-h-14 items-center justify-between gap-4 py-2">
      <div className="min-w-0">
        <label htmlFor={id} className="block text-sm font-medium">
          {label}
        </label>
        {description ? <p className="mt-0.5 text-sm text-muted">{description}</p> : null}
      </div>
      <SwitchControl id={id} checked={checked} onChange={onChange} />
    </div>
  );
}

/** The bare switch (no label row), for a row that already says what it controls; give it a label. */
export function SwitchControl({ checked, onChange, id, label }: { checked: boolean; onChange: (v: boolean) => void; id?: string; label?: string }) {
  return (
    <button
      id={id}
      role="switch"
      type="button"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cx("pressable relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors", checked ? "bg-primary" : "bg-surface-3")}
    >
      <span
        aria-hidden="true"
        className={cx(
          "inline-block size-5 rounded-full shadow-card transition-transform duration-150 ease-(--ease-out) motion-reduce:transition-none",
          checked ? "translate-x-6 bg-primary-fg" : "translate-x-1 bg-surface",
        )}
      />
    </button>
  );
}
