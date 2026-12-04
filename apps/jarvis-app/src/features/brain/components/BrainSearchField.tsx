import { useId } from "react";
import { Search } from "lucide-react";
import { Spinner } from "../../../shared/ui/Spinner";

export function BrainSearchField({ value, onChange, busy }: { value: string; onChange: (q: string) => void; busy: boolean }) {
  const inputId = useId();
  return (
    <>
      <label htmlFor={inputId} className="sr-only">
        Search the brain
      </label>
      <div className="flex h-11 items-center gap-2 rounded-md border border-line-strong bg-surface px-3 focus-within:border-fg/40 pointer-fine:h-9">
        <Search className="size-4 shrink-0 text-subtle" aria-hidden="true" />
        <input
          id={inputId}
          type="search"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Search decisions, projects, people…"
          enterKeyHint="search"
          className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-subtle pointer-fine:text-sm"
        />
        {busy ? <Spinner className="size-4 text-subtle" /> : null}
      </div>
    </>
  );
}
