import { filesFrom } from "../../vision/attachFiles";
import type { ClipboardEvent, DragEvent, KeyboardEvent, Ref } from "react";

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
  /** Files pasted or dropped onto the field (images from the clipboard); text pastes as usual. */
  onFiles?: (files: File[]) => void;
  /** The "/" menu: the field becomes a combobox that points at the highlighted option. */
  menu?: { id: string; open: boolean; activeId: string | undefined };
}

export function ComposerTextarea({ ref, id, label, value, onChange, onKeyDown, placeholder, disabled, describedBy, menu, onFiles }: ComposerTextareaProps) {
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
        onPaste={
          onFiles
            ? (e: ClipboardEvent<HTMLTextAreaElement>) => {
                const files = filesFrom(e.clipboardData);
                if (!files.length) return;
                e.preventDefault();
                onFiles(files);
              }
            : undefined
        }
        onDragOver={onFiles ? (e: DragEvent<HTMLTextAreaElement>) => (e.dataTransfer.types.includes("Files") ? e.preventDefault() : undefined) : undefined}
        onDrop={
          onFiles
            ? (e: DragEvent<HTMLTextAreaElement>) => {
                const files = filesFrom(e.dataTransfer);
                if (!files.length) return;
                e.preventDefault();
                onFiles(files);
              }
            : undefined
        }
        placeholder={placeholder}
        disabled={disabled}
        rows={1}
        enterKeyHint="send"
        aria-describedby={describedBy}
        {...(menu ? { role: "combobox", "aria-autocomplete": "list" as const, "aria-expanded": menu.open, "aria-controls": menu.open ? menu.id : undefined, "aria-activedescendant": menu.open ? menu.activeId : undefined } : {})}
        className="block min-h-11 w-full min-w-0 flex-1 resize-none bg-transparent px-2 py-2.5 text-base outline-none placeholder:text-subtle disabled:cursor-not-allowed pointer-fine:min-h-9 pointer-fine:py-1.5"
      />
    </>
  );
}
