import { useId, type ReactNode } from "react";
import { cx } from "../lib/cx";

export interface OptionCard<T extends string> {
  value: T;
  label: string;
  hint?: ReactNode;
  disabled?: boolean;
  /** A small tag beside the label ("Recommended", "Not set up"). */
  badge?: string;
}

/**
 * A radio group as bordered cards: each looks pressable on its own (border, hover, a radio
 * dot), and the chosen one is filled. For settings with two to four real alternatives.
 */
export function OptionCards<T extends string>({ label, value, options, onChange, columns }: { label: string; value: T | null; options: OptionCard<T>[]; onChange: (v: T) => void; columns?: 1 | 2 | 3 }) {
  const name = useId();
  return (
    <div role="radiogroup" aria-label={label} className={cx("grid gap-2", columns === 3 ? "sm:grid-cols-3" : columns === 2 ? "sm:grid-cols-2" : "grid-cols-1")}>
      {options.map((o) => {
        const checked = o.value === value;
        return (
          <label
            key={o.value}
            className={cx(
              "pressable group flex cursor-pointer items-start gap-3 rounded-lg px-3.5 py-3 ring-1 transition-[background-color,box-shadow] duration-150 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-signal",
              checked ? "bg-surface-2 ring-fg/55" : "ring-line hover:bg-surface-2/60 hover:ring-line-strong",
              o.disabled && "cursor-not-allowed opacity-55 hover:bg-transparent hover:ring-line",
            )}
          >
            <input type="radio" name={name} value={o.value} checked={checked} disabled={o.disabled} onChange={() => onChange(o.value)} className="sr-only" />
            <span
              aria-hidden="true"
              className={cx(
                "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full ring-1 transition-colors",
                checked ? "bg-fg ring-fg" : "ring-line-strong group-hover:ring-muted",
              )}
            >
              <span className={cx("size-1.5 rounded-full bg-bg transition-transform duration-150", checked ? "scale-100" : "scale-0")} />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="flex items-center gap-2">
                <span className="text-sm font-medium text-fg">{o.label}</span>
                {o.badge ? <span className="rounded-full bg-surface-3 px-1.5 py-px text-[10px] font-medium tracking-wide text-muted uppercase">{o.badge}</span> : null}
              </span>
              {o.hint ? <span className="text-xs leading-relaxed text-muted">{o.hint}</span> : null}
            </span>
          </label>
        );
      })}
    </div>
  );
}
