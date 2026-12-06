import { useEffect, useMemo, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { Folder } from "lucide-react";
import { api } from "../../../shared/api";
import { queryKeys } from "../../../shared/api/queryKeys";
import { cx } from "../../../shared/lib/cx";
import { FileIcon } from "../../code/fileIcons";
import { fuzzyFilter } from "../../code/fuzzy";
import { mentionCandidates } from "./mentions";

export const mentionOptionId = (listId: string, i: number) => `${listId}-mention-${i}`;
const SHOWN = 40;

/** The project's files and folders matching an "@" query, fetched once the menu opens. */
export function useMentionMatches(open: boolean, workspaceId: string | undefined, query: string) {
  const paths = useQuery({
    queryKey: queryKeys.workspacePaths(workspaceId ?? ""),
    queryFn: ({ signal }) => api.listWorkspacePaths(workspaceId!, signal),
    enabled: open && !!workspaceId,
    staleTime: 30_000,
  });
  const candidates = useMemo(() => mentionCandidates(paths.data?.paths ?? []), [paths.data]);
  const matches = useMemo(() => (open ? fuzzyFilter(candidates, query, SHOWN).map((r) => r.path) : []), [open, candidates, query]);
  return { matches, loading: open && !!workspaceId && paths.isPending };
}

const nameOf = (p: string) => {
  const t = p.endsWith("/") ? p.slice(0, -1) : p;
  return t.slice(t.lastIndexOf("/") + 1);
};
const dirOf = (p: string) => {
  const t = p.endsWith("/") ? p.slice(0, -1) : p;
  const i = t.lastIndexOf("/");
  return i > 0 ? t.slice(0, i) : "";
};

/** The list under "@": a file or folder per row, with its icon and where it lives. */
export function MentionMenu({ id, items, active, loading, onPick, onHover }: { id: string; items: string[]; active: number; loading: boolean; onPick: (path: string) => void; onHover: (i: number) => void }) {
  const listRef = useRef<HTMLUListElement>(null);
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`#${CSS.escape(mentionOptionId(id, active))}`)?.scrollIntoView({ block: "nearest" });
  }, [id, active]);
  return (
    <div className="absolute inset-x-0 bottom-full z-30 mb-2 overflow-hidden rounded-xl bg-surface shadow-float">
      <ul ref={listRef} id={id} role="listbox" aria-label="Files and folders" className="max-h-80 overflow-y-auto overscroll-contain p-1.5">
        {items.map((path, i) => {
          const on = i === active;
          const dir = path.endsWith("/");
          return (
            <li
              key={path}
              id={mentionOptionId(id, i)}
              role="option"
              aria-selected={on}
              onMouseDown={(e) => e.preventDefault()}
              onMouseMove={() => (on ? undefined : onHover(i))}
              onClick={() => onPick(path)}
              className={cx("flex min-h-10 cursor-pointer items-center gap-3 rounded-md px-2.5 py-1.5 pointer-fine:min-h-9", on ? "bg-surface-2" : "")}
            >
              <span aria-hidden="true" className="flex w-5 shrink-0 justify-center">
                {dir ? <Folder className="size-4 text-subtle" strokeWidth={1.75} /> : <FileIcon name={nameOf(path)} />}
              </span>
              <span className="shrink-0 text-sm text-fg">{nameOf(path)}</span>
              <span className="min-w-0 truncate font-mono text-xs text-subtle">{dirOf(path)}</span>
            </li>
          );
        })}
        {loading ? <li className="px-2.5 py-2 text-xs text-muted">Reading the project…</li> : null}
        {!loading && items.length === 0 ? <li className="px-2.5 py-2 text-xs text-muted">No file matches.</li> : null}
      </ul>
    </div>
  );
}
