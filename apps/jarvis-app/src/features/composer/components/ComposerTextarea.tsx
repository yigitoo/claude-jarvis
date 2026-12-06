import { filesFrom } from "../../vision/attachFiles";
import { useRef, type ClipboardEvent, type DragEvent, type KeyboardEvent, type Ref } from "react";
import { cx } from "../../../shared/lib/cx";
import { MentionBackdrop } from "../mention/MentionBackdrop";
import { splitMentions } from "../mention/mentions";

/** Shared by the field and the mention layer under it: they must wrap the same text the same way. */
const TEXT_BOX = "px-2 py-2.5 text-base break-words whitespace-pre-wrap pointer-fine:py-1.5";

export interface ComposerTextareaProps {
  ref: Ref<HTMLTextAreaElement>;
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  onKeyDown: (e: KeyboardEvent<HTMLTextAreaElement>) => void;
  /** Where the caret is after typing or moving it (the "@" menu reads it). */
  onCaret?: (caret: number) => void;
  placeholder: string;
  disabled?: boolean;
  describedBy: string;
  /** Files pasted or dropped onto the field (images from the clipboard); text pastes as usual. */
  onFiles?: (files: File[]) => void;
  /** The "/" menu: the field becomes a combobox that points at the highlighted option. */
  menu?: { id: string; open: boolean; activeId: string | undefined };
}

export function ComposerTextarea({ ref, id, label, value, onChange, onKeyDown, placeholder, disabled, describedBy, menu, onFiles, onCaret }: ComposerTextareaProps) {
  const backdrop = useRef<HTMLDivElement>(null);
  // Only with a mention does the field hand its letters to the layer under it.
  const mentions = splitMentions(value).some((p) => p.type === "mention");
  return (
    <div className="relative min-w-0 flex-1">
      {mentions ? <MentionBackdrop ref={backdrop} text={value} className={cx("pointer-events-none absolute inset-0 overflow-hidden text-fg", TEXT_BOX)} /> : null}
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <textarea
        ref={ref}
        id={id}
        value={value}
        onChange={(e) => {
          onCaret?.(e.target.selectionStart);
          onChange(e.target.value);
        }}
        onScroll={(e) => {
          if (backdrop.current) backdrop.current.scrollTop = e.currentTarget.scrollTop;
        }}
        onSelect={onCaret ? (e) => onCaret(e.currentTarget.selectionStart) : undefined}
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
        className={cx(
          "relative block min-h-11 w-full min-w-0 resize-none bg-transparent outline-none [scrollbar-width:none] placeholder:text-subtle disabled:cursor-not-allowed pointer-fine:min-h-9",
          TEXT_BOX,
          mentions && "text-transparent caret-fg selection:bg-signal/30",
        )}
      />
    </div>
  );
}
