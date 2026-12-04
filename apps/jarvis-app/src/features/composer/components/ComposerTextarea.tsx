import type { KeyboardEvent, Ref } from "react";

export interface ComposerTextareaProps {
  ref: Ref<HTMLTextAreaElement>;
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  onKeyDown: (e: KeyboardEvent<HTMLTextAreaElement>) => void;
  placeholder: string;
  disabled?: boolean;
  describedBy: string;
}

export function ComposerTextarea({ ref, id, label, value, onChange, onKeyDown, placeholder, disabled, describedBy }: ComposerTextareaProps) {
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
        rows={1}
        enterKeyHint="send"
        aria-describedby={describedBy}
        className="block min-h-11 w-full min-w-0 flex-1 resize-none bg-transparent px-2 py-2.5 text-base outline-none placeholder:text-subtle disabled:cursor-not-allowed pointer-fine:min-h-9 pointer-fine:py-1.5"
      />
    </>
  );
}
