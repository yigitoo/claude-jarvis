import { useId, type ReactNode } from "react";
import { ChevronsUpDown } from "lucide-react";
import { cx } from "../lib/cx";

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
  /** Shown under this heading (an <optgroup>). */
  group?: string;
}

/** Native <select> (best picker on phones, fully accessible) dressed as a compact pill. */
export function SelectPill({
  label,
  value,
  options,
  onChange,
  icon,
  className,
  visibleLabel,
}: {
  label: string;
  value: string;
  options: SelectOption[];
  onChange: (v: string) => void;
  icon?: ReactNode;
  className?: string;
  /** Text shown in the pill; defaults to the selected option's label. */
  visibleLabel?: string;
}) {
  const id = useId();
  const current = options.find((o) => o.value === value);
  return (
    <div className={cx("relative inline-flex h-11 min-w-0 items-center rounded-md bg-surface-2 px-1 hover:bg-surface-3 has-focus-visible:outline-2 has-focus-visible:outline-signal pointer-fine:h-8", className)}>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <span aria-hidden="true" className="pointer-events-none flex min-w-0 items-center gap-1.5 pr-1.5 pl-2.5 text-xs font-medium">
        {icon}
        <span className="truncate">{visibleLabel ?? current?.label ?? "Choose"}</span>
        <ChevronsUpDown className="size-3.5 shrink-0 text-subtle" />
      </span>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="absolute inset-0 size-full cursor-pointer appearance-none opacity-0"
      >
        {groups(options).map(([group, list]) =>
          group ? (
            <optgroup key={group} label={group}>
              {list.map((o) => (
                <option key={o.value} value={o.value} disabled={o.disabled}>
                  {o.label}
                </option>
              ))}
            </optgroup>
          ) : (
            list.map((o) => (
              <option key={o.value} value={o.value} disabled={o.disabled}>
                {o.label}
              </option>
            ))
          ),
        )}
      </select>
    </div>
  );
}

/** Options in order, gathered under their `group` (ungrouped ones stay loose). */
function groups(options: SelectOption[]): [string | undefined, SelectOption[]][] {
  const out: [string | undefined, SelectOption[]][] = [];
  for (const o of options) {
    const last = out[out.length - 1];
    if (last && last[0] === o.group) last[1].push(o);
    else out.push([o.group, [o]]);
  }
  return out;
}
