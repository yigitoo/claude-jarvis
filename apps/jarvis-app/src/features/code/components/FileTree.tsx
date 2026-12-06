import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, File, FileCode2, FileJson, FileText, Folder, FolderOpen, Link2 } from "lucide-react";
import type { WorkspaceEntry } from "@superskill/protocol";
import { api } from "../../../shared/api";
import { queryKeys } from "../../../shared/api/queryKeys";
import { cx } from "../../../shared/lib/cx";
import { createStore } from "../../../shared/lib/createStore";

/** Folders the user opened, per workspace, for this session. */
const expandedStore = createStore<Record<string, ReadonlySet<string>>>({});
const DIR_STALE_MS = 10_000;

function toggle(ws: string, path: string): void {
  expandedStore.set((all) => {
    const set = new Set(all[ws] ?? []);
    if (set.has(path)) set.delete(path);
    else set.add(path);
    return { ...all, [ws]: set };
  });
}

/** Closes every folder of a workspace's tree. */
export function collapseTree(ws: string): void {
  expandedStore.set((all) => ({ ...all, [ws]: new Set<string>() }));
}

/** Opens every folder above a file, so the tree shows where it is. */
export function revealInTree(ws: string, path: string): void {
  const parts = path.split("/").slice(0, -1);
  expandedStore.set((all) => {
    const set = new Set(all[ws] ?? []);
    parts.forEach((_, i) => set.add(parts.slice(0, i + 1).join("/")));
    return { ...all, [ws]: set };
  });
}

const CODE = /\.(m?[jt]sx?|c[jt]s|py|rs|go|rb|swift|kt|java|c|cc|cpp|h|hpp|css|scss|html?|vue|svelte|sh|sql|lua)$/i;
function iconFor(e: WorkspaceEntry) {
  if (/\.(json|jsonc|ya?ml|toml)$/i.test(e.name)) return FileJson;
  if (CODE.test(e.name)) return FileCode2;
  if (/\.(md|mdx|txt|rst)$/i.test(e.name)) return FileText;
  return File;
}

/**
 * The project's folders, one level fetched at a time as they open. Arrow keys move between rows
 * (the tree pattern): Right opens a folder, Left closes it.
 */
export function FileTree({ workspaceId, activePath, onOpen }: { workspaceId: string; activePath: string | null; onOpen: (path: string) => void }) {
  const expanded = expandedStore.use()[workspaceId] ?? new Set<string>();
  return (
    <div
      role="tree"
      aria-label="Files"
      className="py-1 outline-none"
      tabIndex={activePath ? -1 : 0}
      onFocus={(e) => {
        if (e.target === e.currentTarget) e.currentTarget.querySelector<HTMLElement>("[role=treeitem]")?.focus();
      }}
      onKeyDown={(e) => {
        if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
        const rows = [...e.currentTarget.querySelectorAll<HTMLElement>("[role=treeitem]")];
        const i = rows.indexOf(document.activeElement as HTMLElement);
        const next = rows[e.key === "ArrowDown" ? i + 1 : i - 1];
        if (next) {
          e.preventDefault();
          next.focus();
        }
      }}
    >
      <DirChildren workspaceId={workspaceId} path="" depth={0} expanded={expanded} activePath={activePath} onOpen={onOpen} />
    </div>
  );
}

function DirChildren({ workspaceId, path, depth, expanded, activePath, onOpen }: { workspaceId: string; path: string; depth: number; expanded: ReadonlySet<string>; activePath: string | null; onOpen: (path: string) => void }) {
  const dir = useQuery({
    queryKey: queryKeys.workspaceDir(workspaceId, path),
    queryFn: ({ signal }) => api.listWorkspaceDir(workspaceId, path, signal),
    staleTime: DIR_STALE_MS,
  });
  const pad = { paddingLeft: `${8 + depth * 14}px` };
  if (dir.isPending) return <div style={pad} className="h-7 animate-pulse py-1 text-xs text-subtle">…</div>;
  if (dir.isError) return <div style={pad} className="py-1 pr-2 text-xs text-danger-text">{dir.error.message}</div>;
  if (dir.data.entries.length === 0) return <div style={pad} className="py-1 text-xs text-subtle italic">Empty</div>;
  return (
    <div role="group">
      {dir.data.entries.map((e) => (
        <TreeRow key={e.path} entry={e} workspaceId={workspaceId} depth={depth} expanded={expanded} activePath={activePath} onOpen={onOpen} />
      ))}
    </div>
  );
}

function TreeRow({ entry: e, workspaceId, depth, expanded, activePath, onOpen }: { entry: WorkspaceEntry; workspaceId: string; depth: number; expanded: ReadonlySet<string>; activePath: string | null; onOpen: (path: string) => void }) {
  const isDir = e.type === "dir";
  const open = isDir && expanded.has(e.path);
  const active = !isDir && e.path === activePath;
  const [hover, setHover] = useState(false);
  const Icon = isDir ? (open ? FolderOpen : Folder) : iconFor(e);
  return (
    <>
      <div
        role="treeitem"
        tabIndex={active ? 0 : -1}
        aria-expanded={isDir ? open : undefined}
        aria-selected={active}
        aria-level={depth + 1}
        title={e.path}
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        onClick={() => (isDir ? toggle(workspaceId, e.path) : onOpen(e.path))}
        onKeyDown={(k) => {
          if (k.key === "Enter" || k.key === " ") {
            k.preventDefault();
            if (isDir) toggle(workspaceId, e.path);
            else onOpen(e.path);
          } else if (isDir && k.key === "ArrowRight" && !open) toggle(workspaceId, e.path);
          else if (isDir && k.key === "ArrowLeft" && open) toggle(workspaceId, e.path);
        }}
        style={{ paddingLeft: `${8 + depth * 14}px` }}
        className={cx(
          "flex h-9 cursor-default items-center gap-1.5 pr-2 text-sm outline-none select-none pointer-fine:h-[26px] pointer-fine:text-[13px]",
          "focus-visible:ring-1 focus-visible:ring-signal focus-visible:ring-inset",
          active ? "bg-signal-soft text-fg" : "text-muted hover:bg-surface-2 hover:text-fg",
        )}
      >
        <ChevronRight className={cx("size-3.5 shrink-0 text-subtle transition-transform duration-100", isDir ? (open ? "rotate-90" : "") : "invisible")} strokeWidth={2} aria-hidden="true" />
        <Icon className={cx("size-4 shrink-0", active ? "text-signal" : isDir ? "text-subtle" : "text-subtle")} strokeWidth={1.75} aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate">{e.name}</span>
        {e.link ? <Link2 className="size-3 shrink-0 text-subtle" strokeWidth={2} aria-label="link" /> : null}
        {hover && !isDir && e.size !== undefined ? <span className="shrink-0 font-mono text-[11px] text-subtle tabular-nums">{e.size < 1024 ? `${e.size} B` : `${Math.round(e.size / 1024)} KB`}</span> : null}
      </div>
      {open ? <DirChildren workspaceId={workspaceId} path={e.path} depth={depth + 1} expanded={expanded} activePath={activePath} onOpen={onOpen} /> : null}
    </>
  );
}
