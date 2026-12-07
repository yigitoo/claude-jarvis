import { useState } from "react";
import { FolderInput, MessageSquarePlus, MoreHorizontal, Pencil, Share2, Star, StarOff, Trash2, Eye } from "lucide-react";
import type { LibraryFile, LibraryFolder } from "@superskill/protocol";
import { cx } from "../../../shared/lib/cx";
import { shortAgo } from "../../../shared/lib/format";
import { deleteAfterConfirm } from "../../../shared/ui/confirmDelete";
import { InlineRename } from "../../../shared/ui/InlineRename";
import { Menu, type MenuItem } from "../../../shared/ui/Menu";
import { FileIcon } from "../../code/fileIcons";
import { fileSize } from "../../hub/useHub";
import { useLibraryPreview } from "../useLibrary";

export interface ItemActions {
  open: (f: LibraryFile) => void;
  useInChat: (f: LibraryFile) => void;
  favorite: (f: LibraryFile, on: boolean) => void;
  rename: (f: LibraryFile, name: string) => void;
  move: (f: LibraryFile) => void;
  share: (f: LibraryFile) => void;
  remove: (f: LibraryFile) => void;
}

/** What one file can do, in the order people reach for it. */
function itemMenu(f: LibraryFile, a: ItemActions, startRename: () => void): MenuItem[] {
  return [
    { label: "Open", icon: Eye, onSelect: () => a.open(f) },
    { label: "Use in chat", icon: MessageSquarePlus, onSelect: () => a.useInChat(f) },
    { label: f.favorite ? "Remove from favorites" : "Add to favorites", icon: f.favorite ? StarOff : Star, onSelect: () => a.favorite(f, !f.favorite) },
    { label: "Rename", icon: Pencil, onSelect: startRename, separated: true },
    { label: "Move to folder", icon: FolderInput, onSelect: () => a.move(f) },
    { label: "Share to Hub", icon: Share2, onSelect: () => a.share(f) },
    {
      label: "Delete",
      icon: Trash2,
      tone: "danger",
      separated: true,
      onSelect: () => deleteAfterConfirm({ title: `Delete “${f.name}”?`, description: "It leaves your Library on every device. A copy you shared to the Hub stays there.", confirmLabel: "Delete" }, () => a.remove(f)),
    },
  ];
}

const typeLabel = (f: LibraryFile): string => {
  const dot = f.name.lastIndexOf(".");
  if (dot > 0 && dot < f.name.length - 1) return f.name.slice(dot + 1).toUpperCase();
  return f.mediaType.split("/")[1]?.toUpperCase() ?? "FILE";
};

function Meta({ f, now, folder }: { f: LibraryFile; now: number; folder?: string }) {
  return (
    <span className="micro-label mt-0.5 flex min-w-0 items-center gap-1.5">
      <span className="shrink-0">{typeLabel(f)}</span>
      <span aria-hidden="true">·</span>
      <span className="shrink-0 tabular-nums">{fileSize(f.size)}</span>
      <span aria-hidden="true">·</span>
      <time dateTime={f.createdAt} className="shrink-0">{shortAgo(f.createdAt, now)}</time>
      {folder ? (
        <>
          <span aria-hidden="true">·</span>
          <span className="truncate">{folder}</span>
        </>
      ) : null}
    </span>
  );
}

function Preview({ f, className, iconClass }: { f: LibraryFile; className: string; iconClass: string }) {
  const url = useLibraryPreview(f);
  return (
    <span aria-hidden="true" className={cx("flex items-center justify-center overflow-hidden bg-surface-2", className)}>
      {url ? <img src={url} alt="" loading="lazy" decoding="async" className="size-full object-cover" /> : <FileIcon name={f.name} className={iconClass} />}
    </span>
  );
}

function MoreMenu({ f, actions, onRename }: { f: LibraryFile; actions: ItemActions; onRename: () => void }) {
  return (
    <Menu
      label={`Actions for ${f.name}`}
      placement="down"
      items={itemMenu(f, actions, onRename)}
      trigger={<MoreHorizontal className="size-4.5" aria-hidden="true" />}
      triggerClassName="pressable inline-flex size-11 shrink-0 items-center justify-center rounded-md text-muted hover:bg-surface-3 hover:text-fg pointer-fine:size-8"
    />
  );
}

/** A card in the grid: a picture (or the file's icon) over its name. */
export function LibraryCard({ f, now, actions }: { f: LibraryFile; now: number; actions: ItemActions }) {
  const [renaming, setRenaming] = useState(false);
  return (
    <div className="group relative flex min-w-0 flex-col overflow-hidden rounded-lg bg-surface ring-1 ring-line transition-shadow hover:ring-line-strong">
      <button type="button" onClick={() => actions.open(f)} className="pressable block text-left" aria-label={`Open ${f.name}`}>
        <Preview f={f} className="aspect-[4/3] w-full border-b border-line" iconClass="size-9" />
      </button>
      {f.favorite ? (
        <span className="pointer-events-none absolute top-2 left-2 inline-flex size-6 items-center justify-center rounded-full bg-surface/90 shadow-card">
          <Star className="size-3.5 fill-current text-ochre" aria-label="Favorite" />
        </span>
      ) : null}
      <div className="flex min-w-0 items-start gap-1 py-2 pr-1 pl-3">
        <div className="min-w-0 flex-1 pt-0.5">
          {renaming ? (
            <InlineRename value={f.name} label={`Rename ${f.name}`} className="w-full" onSave={(name) => actions.rename(f, name)} onDone={() => setRenaming(false)} />
          ) : (
            <p className="truncate text-sm font-medium" title={f.name}>{f.name}</p>
          )}
          {/* Cards are narrow on phones: the folder shows in the list view and the folder itself. */}
          <Meta f={f} now={now} />
        </div>
        <MoreMenu f={f} actions={actions} onRename={() => setRenaming(true)} />
      </div>
    </div>
  );
}

/** A row in the list view: denser, for scanning many names. */
export function LibraryRow({ f, now, actions, folders }: { f: LibraryFile; now: number; actions: ItemActions; folders: Map<string, LibraryFolder> }) {
  const [renaming, setRenaming] = useState(false);
  return (
    <div className="flex min-w-0 items-center gap-3 py-2 pr-2 pl-3 hover:bg-surface-2">
      <button type="button" onClick={() => actions.open(f)} className="pressable shrink-0 rounded-md" aria-label={`Open ${f.name}`}>
        <Preview f={f} className="size-10 rounded-md ring-1 ring-line/60" iconClass="size-5" />
      </button>
      <div className="min-w-0 flex-1">
        {renaming ? (
          <InlineRename value={f.name} label={`Rename ${f.name}`} className="w-full" onSave={(name) => actions.rename(f, name)} onDone={() => setRenaming(false)} />
        ) : (
          <button type="button" onClick={() => actions.open(f)} className="pressable flex max-w-full items-center gap-1.5 text-left text-[15px] font-medium">
            <span className="truncate">{f.name}</span>
            {f.favorite ? <Star className="size-3.5 shrink-0 fill-current text-ochre" aria-label="Favorite" /> : null}
          </button>
        )}
        <Meta f={f} now={now} folder={f.folderId ? folders.get(f.folderId)?.name : undefined} />
      </div>
      <MoreMenu f={f} actions={actions} onRename={() => setRenaming(true)} />
    </div>
  );
}
