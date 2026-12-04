import { useId, type InputHTMLAttributes } from "react";
import { Search } from "lucide-react";
import { Loader } from "./Loader";

export interface SearchFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "value"> {
  label: string;
  value: string;
  onChange: (q: string) => void;
  busy?: boolean;
}

/** A rounded tonal search field. The label is for assistive tech; the placeholder hints. */
export function SearchField({ label, value, onChange, busy, ...rest }: SearchFieldProps) {
  const id = useId();
  return (
    <div className="flex h-12 items-center gap-2.5 rounded-lg bg-surface-2 px-4 focus-within:outline-1 focus-within:outline-signal/60 pointer-fine:h-10">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <Search className="size-4.5 shrink-0 text-subtle" strokeWidth={1.75} aria-hidden="true" />
      <input
        id={id}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        enterKeyHint="search"
        {...rest}
        className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-subtle"
      />
      {busy ? <Loader className="size-3.5 text-subtle" /> : null}
    </div>
  );
}
