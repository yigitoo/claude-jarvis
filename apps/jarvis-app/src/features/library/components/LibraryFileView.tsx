import { useEffect } from "react";
import { Download, MessageSquarePlus, X } from "lucide-react";
import type { LibraryFile } from "@superskill/protocol";
import { useIsWide } from "../../../shared/hooks/useMediaQuery";
import { useModalDialog } from "../../../shared/hooks/useModalDialog";
import { Button } from "../../../shared/ui/Button";
import { FullscreenDialog } from "../../../shared/ui/FullscreenDialog";
import { IconButton } from "../../../shared/ui/IconButton";
import { Loader } from "../../../shared/ui/Loader";
import { Markdown } from "../../../shared/ui/Markdown";
import { Notice } from "../../../shared/ui/Notice";
import { FileIcon } from "../../code/fileIcons";
import { fileSize } from "../../hub/useHub";
import { BytesViewer } from "../../viewers/FileViewer";
import { viewerKind } from "../../viewers/kind";
import { useLibraryRaw, useMarkUsed } from "../useLibrary";

const TEXT_MAX = 512 * 1024;

function decodeText(data: ArrayBuffer): string | null {
  try {
    const s = new TextDecoder("utf-8", { fatal: true }).decode(data);
    return s.includes("\u0000") ? null : s;
  } catch {
    return null;
  }
}

function save(name: string, bytes: ArrayBuffer): void {
  const url = URL.createObjectURL(new Blob([bytes]));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** One Library file opened: in its viewer (pictures, PDFs, sheets, documents), as text, or to download. */
export function LibraryFileView({ file, onClose, onUseInChat }: { file: LibraryFile; onClose: () => void; onUseInChat: () => void }) {
  const kind = viewerKind(file.name);
  const raw = useLibraryRaw(file);
  const markUsed = useMarkUsed();
  // Opening it counts as using it (Recent), once per file.
  useEffect(() => markUsed(file.id), [file.id]);
  const text = !kind && raw.data && file.size <= TEXT_MAX ? decodeText(raw.data) : null;

  return (
    <section aria-label={file.name} className="flex h-full min-h-0 flex-col bg-bg">
      <header data-tauri-drag-region className="flex min-h-14 shrink-0 items-center gap-1 border-b border-line pr-1 pl-4 wide:gap-2 wide:pr-2 wide:pl-5">
        <div className="min-w-0 flex-1 py-2">
          <h2 className="truncate text-[15px] leading-tight font-semibold tracking-tight wide:text-base">{file.name}</h2>
          <p className="mt-0.5 truncate text-xs text-muted tabular-nums">
            {fileSize(file.size)} · {file.source === "chat" ? "From a chat" : "Uploaded"}
          </p>
        </div>
        <Button size="sm" variant="ghost" onClick={onUseInChat}>
          <MessageSquarePlus className="size-4" aria-hidden="true" /> <span className="hidden wide:inline">Use in chat</span>
        </Button>
        <IconButton label="Download" disabled={!raw.data} onClick={() => raw.data && save(file.name, raw.data)}>
          <Download className="size-4.5" strokeWidth={1.75} aria-hidden="true" />
        </IconButton>
        <IconButton label="Close" onClick={onClose}>
          <X className="size-5 pointer-fine:size-4.5" aria-hidden="true" />
        </IconButton>
      </header>
      <div className="flex min-h-0 flex-1 flex-col overflow-auto">
        {raw.isPending ? (
          <div className="flex h-40 items-center justify-center"><Loader /></div>
        ) : raw.isError ? (
          <div className="p-5"><Notice tone="danger" title="Couldn't load the file">{raw.error.message}</Notice></div>
        ) : kind ? (
          <BytesViewer data={raw.data} path={file.name} kind={kind} />
        ) : text !== null && /\.(md|markdown)$/i.test(file.name) ? (
          <Markdown source={text} wikilinks={false} className="page-x w-full py-6" />
        ) : text !== null ? (
          <pre className="page-x py-5 font-mono text-[13px] leading-relaxed whitespace-pre-wrap text-fg">{text}</pre>
        ) : (
          <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
            <FileIcon name={file.name} className="size-10" />
            <p className="text-sm text-muted">{fileSize(file.size)} · no preview for this kind of file</p>
            <Button size="sm" onClick={() => save(file.name, raw.data)}>
              <Download className="size-4" aria-hidden="true" /> Download
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}

/** Phones: full screen. Desktop: a large popup over the page, like a Hub item. */
export function LibraryFileDialog({ file, onClose, onUseInChat }: { file: LibraryFile; onClose: () => void; onUseInChat: () => void }) {
  const desktop = useIsWide();
  if (!desktop)
    return (
      <FullscreenDialog label={file.name} onClose={onClose}>
        <LibraryFileView file={file} onClose={onClose} onUseInChat={onUseInChat} />
      </FullscreenDialog>
    );
  return <Popup file={file} onClose={onClose} onUseInChat={onUseInChat} />;
}

function Popup({ file, onClose, onUseInChat }: { file: LibraryFile; onClose: () => void; onUseInChat: () => void }) {
  const { ref, onCancel } = useModalDialog(true, onClose);
  return (
    <dialog ref={ref} aria-label={file.name} onCancel={onCancel} className="jv-sheet bg-transparent">
      <div className="flex h-full items-center justify-center p-6" onClick={(e) => e.target === e.currentTarget && onClose()}>
        <div className="jv-sheet-panel flex h-[min(56rem,90vh)] w-[min(76rem,92vw)] flex-col overflow-hidden rounded-xl bg-surface shadow-float ring-1 ring-line-strong/60">
          <LibraryFileView file={file} onClose={onClose} onUseInChat={onUseInChat} />
        </div>
      </div>
    </dialog>
  );
}
