import { FileViewer } from "../../viewers/FileViewer";
import { viewerKind } from "../../viewers/kind";
import { Notice } from "../../../shared/ui/Notice";
import { Skeleton } from "../../../shared/ui/Skeleton";
import "../code.css";
import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, ChevronsDownUp, Clock, Code2, Copy, FileSearch, MessageSquare, Pencil, RefreshCw, Save, TriangleAlert, WrapText } from "lucide-react";
import { ApiError } from "../../../shared/api";
import { useIsWide } from "../../../shared/hooks/useMediaQuery";
import { cx } from "../../../shared/lib/cx";
import { toast, toastError } from "../../../shared/toast/toast";
import { Button } from "../../../shared/ui/Button";
import { ConfirmDialog } from "../../../shared/ui/ConfirmDialog";
import { EmptyState } from "../../../shared/ui/EmptyState";
import { Loader } from "../../../shared/ui/Loader";
import { ScreenHeader } from "../../../shared/ui/ScreenHeader";
import { useWorkspaces } from "../../computer/hooks/useComputer";
import { updateSettings, useSettings } from "../../settings/store";
import { HOME_DRAFT_KEY } from "../../home/components/HomeComposer";
import { languageFor } from "../languages";
import { definitionHost } from "../definitionPlugin";
import type { Target } from "../definition";
import { DefinitionPicker } from "./DefinitionPicker";
import { activate, anyDirty, closeTab, getTabs, openAt, openFile, prefsStore, recentFiles, recentStore, reloadFile, restoreTabs, saveFile, setPrefs, tabsStore } from "../session";
import { CodeEditor, editorCommands, focusEditor, type CursorInfo } from "./CodeEditor";
import { EditorTabs } from "./EditorTabs";
import { collapseTree, FileTree, revealInTree } from "./FileTree";
import { QuickOpen } from "./QuickOpen";

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
const MOD = isMac ? "⌘" : "Ctrl+";

/** A status-bar switch (Vim, Wrap): text that lights up when on, as in an editor's status bar. */
function StatusToggle({ on, onClick, label, children }: { on: boolean; onClick: () => void; label: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      title={label}
      onClick={onClick}
      className={cx("inline-flex h-full shrink-0 items-center gap-1 px-1.5 hover:text-fg focus-visible:outline-1 focus-visible:outline-signal", on ? "text-signal-text" : "text-subtle")}
    >
      {children}
    </button>
  );
}

/** A quiet icon button in the editor's bars. */
function BarButton({ label, onClick, children, className }: { label: string; onClick: () => void; children: React.ReactNode; className?: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cx("pressable inline-flex size-9 shrink-0 items-center justify-center rounded-md text-subtle hover:bg-surface-2 hover:text-fg focus-visible:outline-2 focus-visible:outline-signal pointer-fine:size-7", className)}
    >
      {children}
    </button>
  );
}

/** The open file's folders, then its name: a folder opens it in the tree. */
function Breadcrumb({ path, onFolder }: { path: string; onFolder: (folder: string) => void }) {
  const parts = path.split("/");
  return (
    <nav aria-label="File path" className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto font-mono text-xs [scrollbar-width:none]">
      {parts.map((part, i) => {
        const last = i === parts.length - 1;
        return (
          <span key={i} className="flex shrink-0 items-center gap-0.5">
            {i > 0 ? <ChevronRight className="size-3 text-subtle/70" strokeWidth={2} aria-hidden="true" /> : null}
            {last ? (
              <span aria-current="page" className="text-fg">{part}</span>
            ) : (
              <button type="button" onClick={() => onFolder(parts.slice(0, i + 1).join("/"))} className="inline-flex items-center rounded-sm px-0.5 text-subtle hover:text-fg focus-visible:outline-1 focus-visible:outline-signal pointer-coarse:min-h-9 pointer-coarse:px-1.5">
                {part}
              </button>
            )}
          </span>
        );
      })}
    </nav>
  );
}

/** No file open: go to one, pick up where you left off, and the keys that matter. */
function Welcome({ project, recent, onOpen, onGoTo, keys }: { project: string; recent: readonly string[]; onOpen: (path: string) => void; onGoTo: () => void; keys: boolean }) {
  return (
    <div className="flex h-full overflow-y-auto">
      <div className="m-auto flex w-full max-w-md flex-col gap-8 px-6 py-10">
        <div className="flex flex-col gap-1.5">
          <p className="micro-label text-subtle">Project</p>
          <h2 className="text-2xl font-semibold tracking-tight">{project}</h2>
        </div>
        <button
          type="button"
          onClick={onGoTo}
          className="pressable flex h-11 items-center gap-2.5 rounded-lg border border-line bg-surface px-3.5 text-left text-sm text-muted shadow-xs hover:border-fg/20 hover:text-fg focus-visible:outline-2 focus-visible:outline-signal"
        >
          <FileSearch className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span className="flex-1">Go to file…</span>
          {keys ? <kbd className="font-mono text-xs text-subtle">{MOD}P</kbd> : null}
        </button>
        {recent.length ? (
          <section aria-label="Recent files" className="flex flex-col gap-2">
            <h3 className="micro-label flex items-center gap-1.5 text-subtle">
              <Clock className="size-3" strokeWidth={2} aria-hidden="true" />
              Recent
            </h3>
            <ul className="flex flex-col">
              {recent.map((p) => (
                <li key={p}>
                  <button
                    type="button"
                    onClick={() => onOpen(p)}
                    className="flex w-full min-w-0 items-baseline gap-2 rounded-md px-2 py-2 text-left hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-signal pointer-fine:py-1.5"
                  >
                    <span className="shrink-0 text-sm text-fg">{p.slice(p.lastIndexOf("/") + 1)}</span>
                    <span className="min-w-0 truncate font-mono text-xs text-subtle">{p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : ""}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {keys ? (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-xs text-subtle">
            <dt><kbd className="font-mono text-muted">{MOD}P</kbd></dt><dd>Go to file</dd>
            <dt><kbd className="font-mono text-muted">{MOD}S</kbd></dt><dd>Save</dd>
            <dt><kbd className="font-mono text-muted">{MOD}F</kbd></dt><dd>Find in file</dd>
          </dl>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Read and edit a project's files: a folder tree, tabs, CodeMirror with search and optional Vim
 * keys. Desktop shows the tree beside the editor; a phone shows one at a time and opens files to
 * read, with Edit a tap away.
 */
export function CodeScreen({ id }: { id?: string }) {
  const [, navigate] = useLocation();
  const wide = useIsWide();
  const qc = useQueryClient();
  const settings = useSettings();
  const workspaces = useWorkspaces();
  const local = workspaces.data ?? [];
  const ws = local.find((w) => w.id === id) ?? local.find((w) => w.id === settings.workspaceId) ?? local[0] ?? null;
  const wsId = ws?.id ?? "";

  const all = tabsStore.use();
  const { tabs, active } = all[wsId] ?? { tabs: [], active: null };
  const tab = tabs.find((t) => t.path === active) ?? null;
  const prefs = prefsStore.use();
  const [quickOpen, setQuickOpen] = useState(false);
  const [cursor, setCursor] = useState<CursorInfo | null>(null);
  const [confirmClose, setConfirmClose] = useState<string | null>(null);
  // Phone: the tree or the editor, and the editor opens to read.
  const [phonePane, setPhonePane] = useState<"files" | "editor">("files");
  const [phoneEdit, setPhoneEdit] = useState(false);

  useEffect(() => {
    if (wsId) restoreTabs(wsId);
  }, [wsId]);

  const readOnly = Boolean(tab?.readOnly) || (!wide && !phoneEdit);
  const showTree = wide || phonePane === "files";
  const vimOn = prefs.vim && wide;
  const showEditor = wide || phonePane === "editor";

  const open = (path: string) => {
    if (!wsId) return;
    openFile(wsId, path);
    revealInTree(wsId, path);
    setPhonePane("editor");
  };

  // Cmd+click (Ctrl+click) on a symbol: open where it is defined, pick among several, or say none.
  const [defPick, setDefPick] = useState<{ name: string; targets: Target[] } | null>(null);
  const goTo = (ws: string, t: Target) => {
    openAt(ws, t.path, t.line, t.col);
    revealInTree(ws, t.path);
    setPhonePane("editor");
  };
  definitionHost.open = goTo;
  definitionHost.pick = (_ws, name, targets) => setDefPick({ name, targets });
  definitionHost.notFound = (name) => toast(name ? `No definition found for ${name}` : "No definition found", "neutral", { duration: 2000 });
  useEffect(() => {
    definitionHost.enabled = true;
    return () => {
      definitionHost.enabled = false;
    };
  }, []);

  const save = async (force = false) => {
    if (!wsId || !tab) return;
    if (tab.readOnly) {
      toast(tab.readOnly, "info");
      return;
    }
    if (!tab.dirty && !force) return;
    try {
      await saveFile(wsId, tab.path, force);
      void qc.invalidateQueries({ queryKey: ["files", wsId] });
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 409)) toastError("Couldn't save", e);
    }
  };

  const requestClose = (path: string) => {
    const t = getTabs(wsId).tabs.find((x) => x.path === path);
    if (t?.dirty) setConfirmClose(path);
    else closeTab(wsId, path);
  };

  // What :w, :q and Cmd+S reach.
  editorCommands.save = () => void save();
  editorCommands.close = () => active && requestClose(active);

  // Screen hotkeys: Cmd+P quick open, Cmd+S save when focus is outside the editor.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === "p" && !e.shiftKey) {
        e.preventDefault();
        setQuickOpen(true);
      } else if (k === "s" && !(e.target instanceof HTMLElement && e.target.closest(".cm-editor"))) {
        e.preventDefault();
        editorCommands.save();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Unsaved edits: the browser asks before leaving the app.
  useEffect(() => {
    const onUnload = (e: BeforeUnloadEvent) => {
      if (anyDirty()) e.preventDefault();
    };
    window.addEventListener("beforeunload", onUnload);
    return () => window.removeEventListener("beforeunload", onUnload);
  }, []);

  const lang = tab ? (languageFor(tab.path)?.name ?? "Plain text") : null;
  const headerActions = ws ? (
    <button
      type="button"
      onClick={() => setQuickOpen(true)}
      title={`Go to file (${MOD}P)`}
      className="pressable inline-flex h-9 items-center gap-2 rounded-md border border-line bg-surface px-3 text-xs text-muted hover:border-fg/20 hover:text-fg focus-visible:outline-2 focus-visible:outline-signal pointer-fine:h-8 wide:w-64"
    >
      <FileSearch className="size-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
      <span className="hidden flex-1 text-left sm:inline">Go to file…</span>
      <kbd className="hidden font-mono text-[11px] text-subtle pointer-fine:inline">{MOD}P</kbd>
    </button>
  ) : null;

  const recent = recentStore.use()[wsId] ?? (wsId ? recentFiles(wsId) : []);
  const askJarvis = (path: string) => {
    sessionStorage.setItem(HOME_DRAFT_KEY, `@${path} `);
    updateSettings({ workspaceId: wsId });
    navigate("/");
  };
  const copyPath = (path: string) => {
    void navigator.clipboard?.writeText(path).then(() => toast("Path copied", "info"), () => toast("Couldn't copy", "danger"));
  };

  const subtitle =
    local.length > 1 ? (
      <select
        aria-label="Project"
        value={wsId}
        onChange={(e) => navigate(`/code/${e.target.value}`)}
        className="max-w-48 cursor-pointer truncate bg-transparent text-xs text-muted outline-none hover:text-fg focus-visible:text-fg"
      >
        {local.map((w) => (
          <option key={w.id} value={w.id}>
            {w.name}
          </option>
        ))}
      </select>
    ) : (
      ws?.name
    );

  return (
    <div className="code-screen flex min-h-0 flex-1 flex-col">
      <ScreenHeader title="Code" subtitle={subtitle} backHref={null} actions={headerActions} />
      {workspaces.isPending ? (
        <div className="page-x flex flex-col gap-3 pt-4">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-64 rounded-lg" />
        </div>
      ) : workspaces.isError ? (
        <div className="page-x pt-4">
          <Notice tone="danger" title="Couldn't load projects">{workspaces.error.message}</Notice>
        </div>
      ) : !ws ? (
        <div className="page-x pt-10">
          <EmptyState icon={Code2} title="No project on this computer">
            Add a folder with <code className="font-mono">jarvis workspace add</code> on the computer, then open it here. Server projects can't be edited from the app yet.
          </EmptyState>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 border-t border-line">
          {showTree ? (
            <aside aria-label="Explorer" className={cx("flex min-h-0 flex-col bg-[var(--code-chrome)]", wide ? "w-64 shrink-0 border-r border-line" : "flex-1")}>
              <div className="flex h-10 shrink-0 items-center gap-0.5 pr-1.5 pl-3">
                <span className="micro-label min-w-0 flex-1 truncate text-subtle">Explorer</span>
                <BarButton label="Collapse folders" onClick={() => collapseTree(wsId)}>
                  <ChevronsDownUp className="size-3.5" strokeWidth={2} aria-hidden="true" />
                </BarButton>
                <BarButton label="Refresh files" onClick={() => void qc.invalidateQueries({ queryKey: ["files", wsId] })}>
                  <RefreshCw className="size-3.5" strokeWidth={2} aria-hidden="true" />
                </BarButton>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto pb-24 wide:pb-4">
                <FileTree workspaceId={wsId} activePath={active} onOpen={open} />
              </div>
            </aside>
          ) : null}

          {showEditor ? (
            <section aria-label="Editor" className="flex min-w-0 flex-1 flex-col bg-[var(--code-bg)]">
              <div className="flex shrink-0 items-stretch bg-[var(--code-chrome)]">
                {!wide ? (
                  <button type="button" onClick={() => setPhonePane("files")} aria-label="Files" className="pressable inline-flex w-11 shrink-0 items-center justify-center text-muted hover:text-fg">
                    <ChevronLeft className="size-5" strokeWidth={2} aria-hidden="true" />
                  </button>
                ) : null}
                <EditorTabs
                  tabs={tabs}
                  active={active}
                  onSelect={(p) => {
                    activate(wsId, p);
                    revealInTree(wsId, p);
                  }}
                  onClose={requestClose}
                />
                {!wide && tab && !tab.readOnly ? (
                  <button
                    type="button"
                    aria-pressed={phoneEdit}
                    onClick={() => setPhoneEdit((v) => !v)}
                    className={cx("pressable inline-flex shrink-0 items-center gap-1.5 px-3 text-xs", phoneEdit ? "text-signal-text" : "text-muted")}
                  >
                    <Pencil className="size-3.5" strokeWidth={2} aria-hidden="true" />
                    {phoneEdit ? "Editing" : "Edit"}
                  </button>
                ) : null}
                {!wide && tab?.dirty ? (
                  <button type="button" onClick={() => void save()} className="pressable inline-flex shrink-0 items-center gap-1.5 px-3 text-xs text-fg">
                    <Save className="size-3.5" strokeWidth={2} aria-hidden="true" />
                    Save
                  </button>
                ) : null}
              </div>

              {tab ? (
                <div className="flex h-9 shrink-0 items-center gap-1 border-b border-line pr-1.5 pl-3">
                  <Breadcrumb path={tab.path} onFolder={(f) => { revealInTree(wsId, `${f}/x`); if (!wide) setPhonePane("files"); }} />
                  <BarButton label="Copy path" onClick={() => copyPath(tab.path)}>
                    <Copy className="size-3.5" strokeWidth={2} aria-hidden="true" />
                  </BarButton>
                  <button
                    type="button"
                    onClick={() => askJarvis(tab.path)}
                    title="Ask Jarvis about this file"
                    className="pressable inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md px-2 text-xs text-muted hover:bg-surface-2 hover:text-fg focus-visible:outline-2 focus-visible:outline-signal pointer-fine:h-7"
                  >
                    <MessageSquare className="size-3.5" strokeWidth={2} aria-hidden="true" />
                    <span className="hidden sm:inline">Ask Jarvis</span>
                  </button>
                </div>
              ) : null}

              {tab?.conflict ? (
                <div role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line bg-danger-soft px-4 py-2 text-sm">
                  <TriangleAlert className="size-4 shrink-0 text-danger-text" strokeWidth={2} aria-hidden="true" />
                  <span className="min-w-0 flex-1">This file changed on the computer since you opened it.</span>
                  <Button size="sm" variant="secondary" onClick={() => void reloadFile(wsId, tab.path)}>
                    Reload, drop mine
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => void save(true)}>
                    Overwrite with mine
                  </Button>
                </div>
              ) : tab?.readOnly && !viewerKind(tab.path) ? (
                <div className="flex items-center gap-2 border-b border-line px-4 py-1.5 text-xs text-muted">{tab.readOnly}</div>
              ) : null}

              <div className="relative min-h-0 flex-1">
                {!tab ? (
                  <Welcome project={ws.name} recent={recent} onOpen={open} onGoTo={() => setQuickOpen(true)} keys={wide} />
                ) : tab.status === "loading" ? (
                  <div className="flex h-full items-center justify-center"><Loader /></div>
                ) : tab.status === "error" ? (
                  <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
                    <p className="text-sm text-danger-text">{tab.error}</p>
                    <div className="flex gap-2">
                      <Button size="sm" variant="secondary" onClick={() => void reloadFile(wsId, tab.path)}>Try again</Button>
                      <Button size="sm" variant="ghost" onClick={() => closeTab(wsId, tab.path)}>Close</Button>
                    </div>
                  </div>
                ) : viewerKind(tab.path) ? (
                  <FileViewer workspaceId={wsId} path={tab.path} kind={viewerKind(tab.path)!} />
                ) : (
                  <CodeEditor workspaceId={wsId} path={tab.path} vim={vimOn} readOnly={readOnly} wrap={prefs.wrap || !wide} onCursor={setCursor} />
                )}
              </div>

              {tab?.status === "ready" && !viewerKind(tab.path) ? (
                <footer aria-label="Status" className="flex h-7 shrink-0 items-center gap-3 border-t border-line bg-[var(--code-chrome)] px-3 font-mono text-[11px] text-subtle safe-bottom">
                  {vimOn && cursor?.vimMode && !readOnly ? (
                    <span className={cx("rounded px-1.5 py-px font-semibold tracking-wider", cursor.vimMode === "NORMAL" ? "bg-surface-3 text-fg" : "bg-signal text-signal-fg")}>{cursor.vimMode}</span>
                  ) : null}
                  {readOnly ? <span>{tab.readOnly ? "Read-only" : "Reading"}</span> : null}
                  <span className="min-w-0 flex-1" />
                  {cursor ? (
                    <span className="shrink-0 tabular-nums">
                      Ln {cursor.line}, Col {cursor.col}
                      {cursor.selected ? ` (${cursor.selected} selected)` : ""}
                    </span>
                  ) : null}
                  <span className="hidden shrink-0 sm:inline">{lang}</span>
                  {wide ? (
                    <>
                      <StatusToggle on={prefs.wrap} onClick={() => setPrefs({ wrap: !prefs.wrap })} label={prefs.wrap ? "Wrap long lines: on" : "Wrap long lines: off"}>
                        <WrapText className="size-3" strokeWidth={2} aria-hidden="true" />
                        Wrap
                      </StatusToggle>
                      <StatusToggle on={prefs.vim} onClick={() => setPrefs({ vim: !prefs.vim })} label={prefs.vim ? "Vim keys: on (:w saves, :q closes)" : "Vim keys: off"}>
                        Vim
                      </StatusToggle>
                    </>
                  ) : null}
                  <span className={cx("shrink-0", tab.dirty && "text-signal-text")}>{tab.saving ? "Saving…" : tab.dirty ? "Unsaved" : "Saved"}</span>
                </footer>
              ) : null}
            </section>
          ) : null}
        </div>
      )}

      {ws ? (
        <QuickOpen
          open={quickOpen}
          workspaceId={wsId}
          onClose={() => {
            setQuickOpen(false);
            requestAnimationFrame(focusEditor);
          }}
          onPick={open}
        />
      ) : null}

      <DefinitionPicker
        name={defPick?.name ?? ""}
        targets={defPick?.targets ?? null}
        onClose={() => {
          setDefPick(null);
          requestAnimationFrame(focusEditor);
        }}
        onPick={(t) => wsId && goTo(wsId, t)}
      />

      <ConfirmDialog
        open={confirmClose !== null}
        onClose={() => setConfirmClose(null)}
        title={`Save changes to ${confirmClose?.slice(confirmClose.lastIndexOf("/") + 1) ?? ""}?`}
        description="Your edits are lost if you close without saving."
        secondary={
          <Button
            variant="ghost"
            onClick={() => {
              if (confirmClose) closeTab(wsId, confirmClose);
              setConfirmClose(null);
            }}
          >
            Don't save
          </Button>
        }
        actions={
          <>
            <Button variant="secondary" className="ring-1 ring-line-strong ring-inset" onClick={() => setConfirmClose(null)}>Cancel</Button>
            <Button
              variant="primary"
              onClick={async () => {
                const p = confirmClose;
                setConfirmClose(null);
                if (!p) return;
                try {
                  if (await saveFile(wsId, p)) closeTab(wsId, p);
                } catch (e) {
                  if (!(e instanceof ApiError && e.status === 409)) toastError("Couldn't save", e);
                }
              }}
            >
              Save
            </Button>
          </>
        }
      />
    </div>
  );
}
