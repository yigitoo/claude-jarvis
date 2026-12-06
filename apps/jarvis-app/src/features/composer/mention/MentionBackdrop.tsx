import { forwardRef } from "react";
import { Folder } from "lucide-react";
import { FileIcon } from "../../code/fileIcons";
import { splitMentions } from "./mentions";

/**
 * Drawn under the composer's textarea, letter for letter, so "@path" shows as a pill with the
 * file's icon in place of the "@" (as Claude shows a mention). The pill's padding is a box-shadow
 * and the icon sits over the invisible "@", so nothing moves and the caret stays where you type.
 */
export const MentionBackdrop = forwardRef<HTMLDivElement, { text: string; className: string }>(function MentionBackdrop({ text, className }, ref) {
  return (
    <div ref={ref} aria-hidden="true" className={className}>
      {splitMentions(text).map((p, i) => {
        if (p.type === "text") return <span key={i}>{p.text}</span>;
        const dir = p.path.endsWith("/");
        const trimmed = dir ? p.path.slice(0, -1) : p.path;
        const name = trimmed.slice(trimmed.lastIndexOf("/") + 1);
        return (
          <span key={i} className="rounded-[5px] bg-signal-soft text-signal-text shadow-[0_0_0_2px_var(--signal-soft)]">
            <span className="relative">
              <span className="invisible">@</span>
              <span className="absolute inset-0 flex items-center justify-center">
                {dir ? <Folder className="size-3.5" strokeWidth={2} /> : <FileIcon name={name} small />}
              </span>
            </span>
            {p.path}
          </span>
        );
      })}
      {/* A last newline needs something after it to take its line, as the textarea gives it one. */}
      {"​"}
    </div>
  );
});
