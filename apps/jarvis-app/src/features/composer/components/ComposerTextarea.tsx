import type { KeyboardEvent, Ref } from "react";
import { cx } from "../../../shared/lib/cx";

export interface ComposerTextareaProps {
  ref: Ref<HTMLTextAreaElement>;
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  onKeyDown: (e: KeyboardEvent<HTMLTextAreaElement>) => void;
  placeholder: string;
  disabled?: boolean;
  compact?: boolean;
  describedBy: string;
}

export function ComposerTextarea({ ref, id, label, value, onChange, onKeyDown, placeholder, disabled, compact, describedBy }: ComposerTextareaProps) {
  return (
    <>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <textarea
        ref={ref}
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        disabled={disabled}
        rows={compact ? 1 : 3}
        enterKeyHint="send"
        aria-describedby={describedBy}
        className={cx(
          "block w-full resize-none bg-transparent px-3.5 text-base outline-none placeholder:text-subtle disabled:cursor-not-allowed",
          compact ? "min-h-11 py-2.5" : "min-h-24 pt-3 pb-1",
        )}
      />
    </>
  );
}
