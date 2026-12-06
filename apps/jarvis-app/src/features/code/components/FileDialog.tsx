import { useEffect } from "react";
import { useLocation } from "wouter";
import { Code2, Save, X } from "lucide-react";
import { useModalDialog } from "../../../shared/hooks/useModalDialog";
import { Button } from "../../../shared/ui/Button";
import { Loader } from "../../../shared/ui/Loader";
import { FileViewer } from "../../viewers/FileViewer";
import { VIEWER_LABEL, viewerKind } from "../../viewers/kind";
import { closeFileDialog, fileDialog } from "../fileDialog";
import { FileIcon } from "../fileIcons";
import { openFile, saveFile, tabsStore } from "../session";
import { CodeEditor, editorCommands } from "./CodeEditor";

/**
 * A file from a chat, opened over it as an editor would: code in CodeMirror (Cmd+S saves, the
 * same tab the Code screen has), documents and sheets in their viewer. Esc or the X closes it.
 */
export function FileDialogHost() {
  const open = fileDialog.use();
  if (!open) return null;
  return <FileDialog key={`${open.workspaceId}:${open.path}`} workspaceId={open.workspaceId} path={open.path} />;
}

function FileDialog({ workspaceId, path }: { workspaceId: string; path: string }) {
  const { ref, onCancel } = useModalDialog(true, closeFileDialog);
  const [, navigate] = useLocation();
  const kind = viewerKind(path);
  const tab = tabsStore.use()[workspaceId]?.tabs.find((t) => t.path === path) ?? null;
  const name = path.slice(path.lastIndexOf("/") + 1);
  const dir = path.slice(0, Math.max(0, path.lastIndexOf("/")));

  useEffect(() => {
    if (!kind) openFile(workspaceId, path);
  }, [workspaceId, path, kind]);
  // While the popup is open, Cmd+S and :w save this file, :q closes the popup.
  useEffect(() => {
    const before = { ...editorCommands };
    editorCommands.save = () => void saveFile(workspaceId, path);
    editorCommands.close = closeFileDialog;
    return () => {
      editorCommands.save = before.save;
      editorCommands.close = before.close;
    };
  }, [workspaceId, path]);

  const inCode = () => {
    openFile(workspaceId, path);
    closeFileDialog();
    navigate(`/code/${workspaceId}`);
  };

  return (
    <dialog ref={ref} aria-label={name} onCancel={onCancel} className="m-auto h-[min(88dvh,960px)] w-[min(94vw,1280px)] max-w-none overflow-hidden rounded-xl bg-bg p-0 text-fg shadow-float ring-1 ring-line backdrop:bg-black/50 backdrop:backdrop-blur-[2px]">
      <div className="flex h-full flex-col">
        <header className="flex h-11 shrink-0 items-center gap-2.5 border-b border-line bg-[var(--code-chrome)] pr-2 pl-4">
          <FileIcon name={name} />
          <span className="truncate text-sm font-medium">{name}</span>
          {dir ? <span className="min-w-0 truncate font-mono text-xs text-subtle">{dir}</span> : null}
          {tab?.dirty ? <span aria-label="Unsaved" className="size-2 shrink-0 rounded-full bg-signal" /> : null}
          <span className="flex-1" />
          {kind ? <span className="text-xs text-subtle">{VIEWER_LABEL[kind]}</span> : tab?.readOnly ? <span className="text-xs text-subtle">Read-only</span> : null}
          {!kind && !tab?.readOnly ? (
            <Button size="sm" variant={tab?.dirty ? "primary" : "ghost"} disabled={!tab?.dirty} loading={tab?.saving} onClick={() => void saveFile(workspaceId, path)}>
              <Save className="size-3.5" aria-hidden="true" />
              Save
            </Button>
          ) : null}
          <Button size="sm" variant="ghost" onClick={inCode} title="Open in the Code screen">
            <Code2 className="size-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Open in Code</span>
          </Button>
          <button type="button" aria-label="Close" onClick={closeFileDialog} className="pressable inline-flex size-8 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-fg">
            <X className="size-4" />
          </button>
        </header>
        {tab?.conflict ? <p role="alert" className="border-b border-line bg-danger-soft px-4 py-2 text-sm">The file changed since you opened it. Open it in Code to reload or overwrite.</p> : null}
        <div className="relative min-h-0 flex-1 bg-[var(--code-bg)]">
          {kind ? (
            <FileViewer workspaceId={workspaceId} path={path} kind={kind} />
          ) : !tab || tab.status === "loading" ? (
            <div className="flex h-full items-center justify-center">
              <Loader />
            </div>
          ) : tab.status === "error" ? (
            <div className="flex h-full items-center justify-center px-6 text-center text-sm text-danger-text">{tab.error}</div>
          ) : (
            <CodeEditor workspaceId={workspaceId} path={path} vim={false} readOnly={Boolean(tab.readOnly)} wrap={false} onCursor={() => undefined} />
          )}
        </div>
      </div>
    </dialog>
  );
}
