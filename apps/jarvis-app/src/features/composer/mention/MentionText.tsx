import { Folder } from "lucide-react";
import { FileIcon } from "../../code/fileIcons";
import { splitMentions } from "./mentions";

/** Text with its "@path" mentions drawn as chips: the file's icon and name, the full path on hover. */
export function MentionText({ text }: { text: string }) {
  return (
    <>
      {splitMentions(text).map((p, i) => {
        if (p.type === "text") return <span key={i}>{p.text}</span>;
        const dir = p.path.endsWith("/");
        const trimmed = dir ? p.path.slice(0, -1) : p.path;
        const name = trimmed.slice(trimmed.lastIndexOf("/") + 1);
        return (
          <span key={i} title={p.path} className="mx-px inline-flex items-center gap-1 rounded-md bg-fg/8 px-1.5 align-[-0.15em] text-[0.9em] leading-snug ring-1 ring-line">
            {dir ? <Folder className="size-3.5 text-subtle" strokeWidth={1.75} aria-hidden="true" /> : <FileIcon name={name} />}
            <span className="sr-only">@</span>
            {name}
            {dir ? "/" : ""}
          </span>
        );
      })}
    </>
  );
}
