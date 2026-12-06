import { useEffect, useRef, useState } from "react";
import { Check, X } from "lucide-react";
import { cx } from "../lib/cx";

/**
 * A text field that replaces a label while renaming. Enter or leaving the field saves, Escape
 * cancels; an empty or unchanged value saves nothing. Inside the field's trailing edge sit
 * Save (only once the text changed) and Cancel, so the field never grows to hold them.
 */
export function InlineRename({ value, label, onSave, onDone, className }: { value: string; label: string; onSave: (next: string) => void; onDone: () => void; className?: string }) {
  const [draft, setDraft] = useState(value);
  const ref = useRef<HTMLInputElement>(null);
  const finished = useRef(false);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  const finish = (save: boolean) => {
    if (finished.current) return;
    finished.current = true;
    const next = draft.trim();
    if (save && next && next !== value) onSave(next);
    onDone();
  };
  const changed = draft.trim() !== "" && draft.trim() !== value;
  const btn = "pressable inline-flex size-6 items-center justify-center rounded-[5px] transition-colors";
  return (
    <span className={cx("relative inline-flex min-w-0", className?.includes("w-full") ? "w-full" : null)}>
      <input
        ref={ref}
        aria-label={label}
        value={draft}
        maxLength={200}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => finish(true)}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter" && !e.nativeEvent.isComposing) {
            e.preventDefault();
            finish(true);
          }
          if (e.key === "Escape") {
            e.preventDefault();
            finish(false);
          }
        }}
        className={cx(
          "min-w-0 rounded-md bg-surface-2 py-1 pl-2 text-fg outline-none ring-1 ring-line-strong transition-[padding] duration-150 focus:ring-2 focus:ring-focus",
          changed ? "pr-[3.75rem]" : "pr-8",
          className,
        )}
      />
      {/* mousedown keeps focus in the field, so blur does not save before the click lands. */}
      <span className="absolute inset-y-0 right-1 flex items-center gap-0.5" onMouseDown={(e) => e.preventDefault()}>
        {changed ? (
          <button type="button" aria-label="Save name" title="Save (Enter)" onClick={(e) => (e.stopPropagation(), finish(true))} className={cx(btn, "jv-pop bg-fg text-bg hover:opacity-90")}>
            <Check className="size-3.5" strokeWidth={2.5} aria-hidden="true" />
          </button>
        ) : null}
        <button type="button" aria-label="Cancel rename" title="Cancel (Esc)" onClick={(e) => (e.stopPropagation(), finish(false))} className={cx(btn, "text-muted hover:bg-surface-3 hover:text-fg")}>
          <X className="size-3.5" strokeWidth={2.25} aria-hidden="true" />
        </button>
      </span>
    </span>
  );
}
