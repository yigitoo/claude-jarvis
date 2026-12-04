import { useId } from "react";
import { cx } from "../lib/cx";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  hint?: string;
  disabled?: boolean;
}

/** Radio group styled as a segmented control. Indicator glides between options (purpose: state). */

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  className,
}: {
  label: string;
  value: T;
  options: SegmentedOption<T>[];
  onChange: (v: T) => void;
  className?: string;
}) {
  const name = useId();
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cx("relative grid rounded-md bg-surface-2 p-0.5", className)}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      <span
        aria-hidden="true"
        className="absolute inset-y-0.5 left-0.5 rounded-[6px] border border-line bg-surface shadow-[0_1px_2px_oklch(0_0_0/0.06)] transition-transform duration-200 ease-(--ease-out) motion-reduce:transition-none"
        style={{ width: `calc((100% - 4px) / ${options.length})`, transform: `translateX(${index * 100}%)` }}
      />
      {options.map((o) => (
        <label
          key={o.value}
          title={o.hint}
          className={cx(
            "relative z-10 flex h-10 cursor-pointer items-center justify-center rounded-[6px] text-sm font-medium transition-colors pointer-fine:h-7",
            o.value === value ? "text-fg" : "text-muted hover:text-fg",
            o.disabled && "cursor-not-allowed opacity-40",
          )}
        >
          <input
            type="radio"
            name={name}
            value={o.value}
            checked={o.value === value}
            disabled={o.disabled}
            onChange={() => onChange(o.value)}
            className="peer sr-only"
          />
          <span className="rounded-sm px-1 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-signal">
            {o.label}
          </span>
        </label>
      ))}
    </div>
  );
}
