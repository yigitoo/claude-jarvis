import { useId } from "react";
import { Check } from "lucide-react";
import { cx } from "../lib/cx";

export interface Choice<T extends string> {
  value: T;
  label: string;
  /** A second line: what this choice does, or why it is unavailable. */
  hint?: string;
  disabled?: boolean;
}

/** A radio group as plain rows with a check: the sheet-friendly picker. */
export function ChoiceList<T extends string>({ label, value, choices, onChange }: { label: string; value: T | null; choices: Choice<T>[]; onChange: (v: T) => void }) {
  const name = useId();
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-col">
      {choices.map((c) => {
        const checked = c.value === value;
        return (
          <label
            key={c.value}
            className={cx(
              "pressable flex min-h-14 cursor-pointer items-center gap-3 rounded-md px-3 py-2 hover:bg-surface-2 has-focus-visible:outline-2 has-focus-visible:outline-signal pointer-fine:min-h-11",
              c.disabled && "cursor-not-allowed opacity-50",
            )}
          >
            <input type="radio" name={name} value={c.value} checked={checked} disabled={c.disabled} onChange={() => onChange(c.value)} className="sr-only" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-base">{c.label}</span>
              {c.hint ? <span className="text-xs text-muted">{c.hint}</span> : null}
            </span>
            <Check className={cx("size-4.5 shrink-0", checked ? "text-fg" : "invisible")} strokeWidth={2} aria-hidden="true" />
          </label>
        );
      })}
    </div>
  );
}
