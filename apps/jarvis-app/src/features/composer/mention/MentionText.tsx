import { FileIcon, FolderIcon } from "../../code/fileIcons";
import { splitMentions } from "./mentions";

/** Text with its "@path" mentions drawn as chips: the file's icon and name, the full path on hover. */
export function MentionText({ text, onOpen }: { text: string; onOpen?: (path: string) => void }) {
  return (
    <>
      {splitMentions(text).map((p, i) => {
        if (p.type === "text") return <span key={i}>{p.text}</span>;
        const dir = p.path.endsWith("/");
        const trimmed = dir ? p.path.slice(0, -1) : p.path;
        const name = trimmed.slice(trimmed.lastIndexOf("/") + 1);
        const Tag = onOpen && !dir ? "button" : "span";
        return (
          <Tag
            key={i}
            title={p.path}
            {...(Tag === "button" ? { type: "button" as const, onClick: () => onOpen!(p.path) } : {})}
            className="mx-px inline-flex items-center gap-1 rounded-md bg-fg/8 px-1.5 align-[-0.15em] text-[0.9em] leading-snug ring-1 ring-line enabled:cursor-pointer enabled:hover:bg-fg/12"
          >
            {dir ? <FolderIcon name={name} small /> : <FileIcon name={name} small />}
            <span className="sr-only">@</span>
            {name}
            {dir ? "/" : ""}
          </Tag>
        );
      })}
    </>
  );
}
