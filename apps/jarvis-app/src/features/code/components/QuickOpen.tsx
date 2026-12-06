import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FileSearch } from "lucide-react";
import { FileIcon } from "../fileIcons";
import { api } from "../../../shared/api";
import { queryKeys } from "../../../shared/api/queryKeys";
import { useModalDialog } from "../../../shared/hooks/useModalDialog";
import { cx } from "../../../shared/lib/cx";
import { fuzzyFilter } from "../fuzzy";

const PATHS_STALE_MS = 30_000;

function Highlighted({ text, hits, offset }: { text: string; hits: ReadonlySet<number>; offset: number }) {
  return (
    <>
      {[...text].map((ch, i) =>
        hits.has(i + offset) ? (
          <b key={i} className="font-semibold text-signal-text">
            {ch}
          </b>
        ) : (
          ch
        ),
      )}
    </>
  );
}

/** Cmd+P: find a file in the project by typing parts of its name. */
export function QuickOpen({ open, workspaceId, onClose, onPick }: { open: boolean; workspaceId: string; onClose: () => void; onPick: (path: string) => void }) {
  const { ref, onCancel } = useModalDialog(open, onClose);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const listId = useId();
  const input = useRef<HTMLInputElement>(null);
  const paths = useQuery({
    queryKey: queryKeys.workspacePaths(workspaceId),
    queryFn: ({ signal }) => api.listWorkspacePaths(workspaceId, signal),
    enabled: open,
    staleTime: PATHS_STALE_MS,
  });
  const results = useMemo(() => fuzzyFilter(paths.data?.paths ?? [], q), [paths.data, q]);

  useEffect(() => {
    if (open) {
      setQ("");
      setSel(0);
      requestAnimationFrame(() => input.current?.focus());
    }
  }, [open]);
  useEffect(() => setSel(0), [q]);
  useEffect(() => {
    document.getElementById(`${listId}-${sel}`)?.scrollIntoView({ block: "nearest" });
  }, [sel, listId]);

  const pick = (path: string | undefined) => {
    if (!path) return;
    onPick(path);
    onClose();
  };

  return (
    <dialog
      ref={ref}
      onCancel={onCancel}
      aria-label="Go to file"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="m-0 mx-auto mt-[12vh] w-[min(40rem,calc(100vw-2rem))] max-w-none overflow-hidden rounded-xl bg-surface p-0 text-fg shadow-[var(--elevation-float)] backdrop:bg-[var(--scrim)]"
    >
      <div className="flex items-center gap-2.5 px-4">
        <FileSearch className="size-4 shrink-0 text-subtle" strokeWidth={1.75} aria-hidden="true" />
        <input
          ref={input}
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-activedescendant={results.length ? `${listId}-${sel}` : undefined}
          aria-label="File name"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" || (e.ctrlKey && e.key === "n")) {
              e.preventDefault();
              setSel((s) => Math.min(s + 1, results.length - 1));
            } else if (e.key === "ArrowUp" || (e.ctrlKey && e.key === "p")) {
              e.preventDefault();
              setSel((s) => Math.max(s - 1, 0));
            } else if (e.key === "Enter") {
              e.preventDefault();
              pick(results[sel]?.path);
            }
          }}
          placeholder="Go to file…"
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
          className="h-12 min-w-0 flex-1 bg-transparent font-mono text-sm outline-none placeholder:text-subtle"
        />
        <kbd className="hidden font-mono text-[11px] text-subtle pointer-fine:inline">esc</kbd>
      </div>
      <div className="h-px bg-line" />
      <ul id={listId} role="listbox" aria-label="Files" className="max-h-[min(24rem,55vh)] overflow-y-auto py-1.5">
        {paths.isPending ? <li className="px-4 py-2 text-sm text-subtle">Reading the project…</li> : null}
        {paths.isError ? <li className="px-4 py-2 text-sm text-danger-text">{paths.error.message}</li> : null}
        {paths.data && results.length === 0 ? <li className="px-4 py-2 text-sm text-subtle">No file matches.</li> : null}
        {results.map((r, i) => {
          const slash = r.path.lastIndexOf("/");
          const name = r.path.slice(slash + 1);
          const dir = slash > 0 ? r.path.slice(0, slash) : "";
          const hits = new Set(r.hits);
          return (
            <li
              key={r.path}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === sel}
              onMouseMove={() => setSel(i)}
              onClick={() => pick(r.path)}
              className={cx("flex min-h-10 cursor-default items-center gap-2.5 px-4 py-1.5 pointer-fine:min-h-8", i === sel ? "bg-signal-soft" : "")}
            >
              <FileIcon name={name} />
              <span className="shrink-0 font-mono text-[13px] text-fg">
                <Highlighted text={name} hits={hits} offset={slash + 1} />
              </span>
              <span className="min-w-0 truncate font-mono text-xs text-subtle">
                <Highlighted text={dir} hits={hits} offset={0} />
              </span>
            </li>
          );
        })}
      </ul>
      {paths.data?.truncated ? <p className="border-t border-line px-4 py-2 text-xs text-subtle">Large project: only the first {paths.data.paths.length.toLocaleString()} files are searched.</p> : null}
    </dialog>
  );
}
