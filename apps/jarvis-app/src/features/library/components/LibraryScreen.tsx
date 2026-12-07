import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { useLocation } from "wouter";
import { ArrowLeft, Folder, FolderPlus, LayoutGrid, LibraryBig, List, MoreHorizontal, Pencil, Plus, SearchX, Trash2, Upload } from "lucide-react";
import type { LibraryFile } from "@superskill/protocol";
import { useNow } from "../../../shared/hooks/useNow";
import { cx } from "../../../shared/lib/cx";
import { readJson, writeJson } from "../../../shared/lib/storage";
import { toast } from "../../../shared/toast/toast";
import { Button } from "../../../shared/ui/Button";
import { ChoiceList } from "../../../shared/ui/ChoiceList";
import { deleteAfterConfirm } from "../../../shared/ui/confirmDelete";
import { EmptyState } from "../../../shared/ui/EmptyState";
import { field } from "../../../shared/ui/fields";
import { IconButton } from "../../../shared/ui/IconButton";
import { InlineRename } from "../../../shared/ui/InlineRename";
import { Menu } from "../../../shared/ui/Menu";
import { Notice } from "../../../shared/ui/Notice";
import { ScreenHeader } from "../../../shared/ui/ScreenHeader";
import { SelectPill } from "../../../shared/ui/SelectPill";
import { Sheet } from "../../../shared/ui/Sheet";
import { Skeleton } from "../../../shared/ui/Skeleton";
import { fileSize, useShareToHub } from "../../hub/useHub";
import { filesFrom } from "../../vision/attachFiles";
import { visibleFiles, type LibrarySort, type LibraryTab } from "../filter";
import { attachToNextMessage, useDeleteLibraryFile, useLibrary, useLibraryFolders, usePatchLibraryFile, useUploadLibraryFiles } from "../useLibrary";
import { LibraryFileDialog } from "./LibraryFileView";
import { LibraryCard, LibraryRow, type ItemActions } from "./LibraryItems";

const TABS: { value: LibraryTab; label: string }[] = [
  { value: "recent", label: "Recent" },
  { value: "favorites", label: "Favorites" },
  { value: "folders", label: "Folders" },
  { value: "images", label: "Images" },
  { value: "all", label: "All" },
];
const SORTS: { value: LibrarySort; label: string }[] = [
  { value: "recent", label: "Last used" },
  { value: "name", label: "Name" },
  { value: "size", label: "Size" },
  { value: "type", label: "Type" },
];
const PREFS_KEY = "jarvis.library.view";
type View = "grid" | "list";
interface Prefs {
  tab: LibraryTab;
  view: View;
  sort: LibrarySort;
}

const EMPTY_COPY: Record<LibraryTab, { title: string; body: string }> = {
  recent: { title: "Your Library is empty", body: "Upload files here, or attach a picture in a chat: it's kept here too, the same on all your devices." },
  favorites: { title: "No favorites yet", body: "Star a file from its menu to keep it here." },
  folders: { title: "This folder is empty", body: "Move files here from their menu, or upload straight into it." },
  images: { title: "No images yet", body: "Pictures you upload or attach in chats show up here." },
  all: { title: "Your Library is empty", body: "Upload files here, or attach a picture in a chat: it's kept here too, the same on all your devices." },
};

/** Every file you uploaded or attached in a chat, kept on the hub: the same on all your devices. */
export function LibraryScreen() {
  const lib = useLibrary();
  const [, navigate] = useLocation();
  const [prefs, setPrefsState] = useState<Prefs>(() => ({ tab: "recent", view: "grid", sort: "recent", ...readJson<Partial<Prefs>>(PREFS_KEY, {}) }));
  const setPrefs = (p: Partial<Prefs>) =>
    setPrefsState((old) => {
      const next = { ...old, ...p };
      writeJson(PREFS_KEY, next);
      return next;
    });
  const [q, setQ] = useState("");
  const [folderId, setFolderId] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [moving, setMoving] = useState<LibraryFile | null>(null);
  const [newFolder, setNewFolder] = useState(false);
  const [dragging, setDragging] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const now = useNow(30_000);

  const upload = useUploadLibraryFiles();
  const patch = usePatchLibraryFile();
  const remove = useDeleteLibraryFile();
  const folders = useLibraryFolders();
  const share = useShareToHub();

  const files = lib.data?.files ?? [];
  const folderList = lib.data?.folders ?? [];
  const folderMap = useMemo(() => new Map(folderList.map((f) => [f.id, f])), [folderList]);
  const openFolder = prefs.tab === "folders" && folderId ? folderMap.get(folderId) : undefined;
  // Searching from the folder list looks through everything.
  const effectiveTab: LibraryTab = prefs.tab === "folders" && !openFolder && q.trim() ? "all" : prefs.tab;
  const shown = visibleFiles(files, { tab: effectiveTab, query: q, sort: prefs.sort, folderId: openFolder?.id ?? null });
  const opened = openId ? files.find((f) => f.id === openId) : undefined;

  const sendToChat = (f: Pick<LibraryFile, "id" | "name" | "mediaType" | "size">) => {
    if (!attachToNextMessage(f)) return;
    toast(`${f.name} goes out with your next message`, "success");
    setOpenId(null);
    navigate("/");
  };
  const actions: ItemActions = {
    open: (f) => setOpenId(f.id),
    useInChat: sendToChat,
    favorite: (f, on) => patch.mutate({ id: f.id, patch: { favorite: on } }),
    rename: (f, name) => patch.mutate({ id: f.id, patch: { name } }),
    move: (f) => setMoving(f),
    share: (f) => share.mutate({ kind: "library", id: f.id }),
    remove: (f) => remove.mutate(f.id),
  };
  const uploadFiles = (list: FileList | readonly File[]) => void upload.upload(list, openFolder?.id ?? null);

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const dropped = filesFrom(e.dataTransfer);
    if (dropped.length) uploadFiles(dropped);
  };

  const showFolders = prefs.tab === "folders" && !openFolder && !q.trim();

  return (
    <div className="flex h-full min-h-0 flex-col">
      <ScreenHeader
        title="Library"
        backHref={null}
        find={{ label: "Search your Library", placeholder: "Search files", value: q, onChange: setQ }}
        actions={
          <Menu
            label="New"
            placement="down"
            trigger={
              <>
                <Plus className="size-4" aria-hidden="true" /> New
              </>
            }
            triggerClassName="pressable inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-3.5 text-xs font-medium text-primary-fg hover:opacity-90 aria-expanded:opacity-90 pointer-fine:h-8"
            items={[
              { label: "Upload files", icon: Upload, onSelect: () => picker.current?.click() },
              { label: "New folder", icon: FolderPlus, onSelect: () => setNewFolder(true) },
            ]}
          />
        }
      />
      <input
        ref={picker}
        type="file"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files?.length) uploadFiles(Array.from(e.target.files));
          e.target.value = "";
        }}
      />
      <div
        className={cx("relative min-h-0 flex-1 overflow-y-auto", dragging && "bg-signal-soft/40")}
        onDragOver={(e) => {
          if (!Array.from(e.dataTransfer.types).includes("Files")) return;
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={(e) => e.currentTarget === e.target && setDragging(false)}
        onDrop={onDrop}
      >
        <div className="page-x pt-3 pb-10 [--page-w:72rem]">
          <Toolbar prefs={prefs} setPrefs={(p) => {
            if (p.tab !== undefined) setFolderId(null);
            setPrefs(p);
          }} usage={lib.data ? `${fileSize(lib.data.usedBytes)} of ${fileSize(lib.data.maxBytes)}` : null} busy={upload.busy} />

          {openFolder ? (
            <FolderBar
              name={openFolder.name}
              onBack={() => setFolderId(null)}
              onRename={(name) => folders.rename.mutate({ id: openFolder.id, name })}
              onDelete={() =>
                deleteAfterConfirm({ title: `Delete the folder “${openFolder.name}”?`, description: "Its files stay in your Library, at the top level.", confirmLabel: "Delete folder" }, () => {
                  folders.remove.mutate(openFolder.id);
                  setFolderId(null);
                })
              }
            />
          ) : null}

          <div className="mt-4">
            {lib.isError && !lib.data ? (
              <Notice tone="danger" title="Couldn't load your Library" action={<Button size="sm" onClick={() => void lib.refetch()}>Try again</Button>}>{lib.error.message}</Notice>
            ) : lib.isPending ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 wide:grid-cols-4">
                {Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="aspect-[4/3.6] rounded-lg" />)}
              </div>
            ) : showFolders ? (
              <FolderGrid folders={folderList} counts={countByFolder(files)} onOpen={setFolderId} onNew={() => setNewFolder(true)} />
            ) : shown.length === 0 ? (
              q.trim() ? (
                <EmptyState icon={SearchX} title={`Nothing matches “${q.trim()}”`} compact>Try part of the name, or a type like pdf or png.</EmptyState>
              ) : (
                <EmptyState
                  icon={LibraryBig}
                  title={EMPTY_COPY[effectiveTab].title}
                  action={<Button size="sm" variant="primary" onClick={() => picker.current?.click()} loading={upload.busy}><Upload className="size-4" aria-hidden="true" /> Upload files</Button>}
                >
                  {EMPTY_COPY[effectiveTab].body}
                </EmptyState>
              )
            ) : prefs.view === "grid" ? (
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 wide:grid-cols-4" aria-label="Files">
                {shown.map((f) => (
                  <li key={f.id} className="min-w-0">
                    <LibraryCard f={f} now={now} actions={actions} />
                  </li>
                ))}
              </ul>
            ) : (
              <ul className="flex flex-col divide-y divide-line overflow-hidden rounded-lg bg-surface ring-1 ring-line" aria-label="Files">
                {shown.map((f) => (
                  <li key={f.id}>
                    <LibraryRow f={f} now={now} actions={actions} folders={folderMap} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        {dragging ? (
          <div aria-hidden="true" className="pointer-events-none absolute inset-3 flex items-center justify-center rounded-xl border-2 border-dashed border-signal bg-bg/70">
            <span className="flex items-center gap-2 text-sm font-medium text-signal-text">
              <Upload className="size-4" /> Drop to add to {openFolder ? openFolder.name : "your Library"}
            </span>
          </div>
        ) : null}
      </div>

      {opened ? <LibraryFileDialog file={opened} onClose={() => setOpenId(null)} onUseInChat={() => sendToChat(opened)} /> : null}
      <MoveSheet
        file={moving}
        folders={folderList}
        onClose={() => setMoving(null)}
        onMove={(f, to) => {
          patch.mutate({ id: f.id, patch: { folderId: to } });
          setMoving(null);
          toast(to ? `Moved to ${folderMap.get(to)?.name ?? "the folder"}` : "Moved to the top level", "success");
        }}
        onNewFolder={() => setNewFolder(true)}
      />
      <NewFolderSheet
        open={newFolder}
        pending={folders.create.isPending}
        onClose={() => setNewFolder(false)}
        onCreate={(name) =>
          folders.create.mutate(name, {
            onSuccess: (f) => {
              setNewFolder(false);
              if (moving) return;
              setPrefs({ tab: "folders" });
              setFolderId(f.id);
            },
          })
        }
      />
    </div>
  );
}

const countByFolder = (files: readonly LibraryFile[]) => {
  const m = new Map<string, number>();
  for (const f of files) if (f.folderId) m.set(f.folderId, (m.get(f.folderId) ?? 0) + 1);
  return m;
};

function Toolbar({ prefs, setPrefs, usage, busy }: { prefs: Prefs; setPrefs: (p: Partial<Prefs>) => void; usage: string | null; busy: boolean }) {
  const viewBtn = (v: View, label: string, Icon: typeof List) => (
    <IconButton label={label} aria-pressed={prefs.view === v} onClick={() => setPrefs({ view: v })} className={cx("size-9 rounded-md pointer-fine:size-8", prefs.view === v ? "bg-surface text-fg shadow-card" : "text-muted")}>
      <Icon className="size-4" aria-hidden="true" />
    </IconButton>
  );
  return (
    <div className="flex flex-col gap-3">
      <div className="-mx-1 flex items-center gap-1 overflow-x-auto px-1 [scrollbar-width:none]" role="tablist" aria-label="Show">
        {TABS.map((t) => (
          <button
            key={t.value}
            type="button"
            role="tab"
            aria-selected={prefs.tab === t.value}
            onClick={() => setPrefs({ tab: t.value })}
            className={cx(
              "pressable h-9 shrink-0 rounded-full px-3.5 text-sm font-medium whitespace-nowrap transition-colors pointer-fine:h-8",
              prefs.tab === t.value ? "bg-primary text-primary-fg" : "text-muted hover:bg-surface-2 hover:text-fg",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-2">
        <SelectPill label="Sort by" value={prefs.sort} options={SORTS} onChange={(v) => setPrefs({ sort: v as LibrarySort })} visibleLabel={`Sort: ${SORTS.find((s) => s.value === prefs.sort)?.label ?? ""}`} />
        <span className="min-w-0 flex-1 truncate text-xs text-subtle tabular-nums" aria-live="polite">
          {busy ? "Uploading…" : usage}
        </span>
        <div className="flex shrink-0 items-center rounded-md bg-surface-2 p-0.5" role="group" aria-label="View">
          {viewBtn("grid", "Grid view", LayoutGrid)}
          {viewBtn("list", "List view", List)}
        </div>
      </div>
    </div>
  );
}

function FolderBar({ name, onBack, onRename, onDelete }: { name: string; onBack: () => void; onRename: (name: string) => void; onDelete: () => void }) {
  const [renaming, setRenaming] = useState(false);
  return (
    <div className="mt-4 flex min-w-0 items-center gap-1">
      <IconButton label="All folders" onClick={onBack}>
        <ArrowLeft className="size-4.5" aria-hidden="true" />
      </IconButton>
      <Folder className="size-4.5 shrink-0 text-folder" aria-hidden="true" />
      <div className="min-w-0 flex-1 pl-1">
        {renaming ? <InlineRename value={name} label="Folder name" className="w-full" onSave={onRename} onDone={() => setRenaming(false)} /> : <h2 className="truncate text-base font-semibold tracking-tight">{name}</h2>}
      </div>
      <Menu
        label={`Folder ${name}`}
        placement="down"
        trigger={<MoreHorizontal className="size-4.5" aria-hidden="true" />}
        triggerClassName="pressable inline-flex size-11 shrink-0 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-fg pointer-fine:size-8"
        items={[
          { label: "Rename folder", icon: Pencil, onSelect: () => setRenaming(true) },
          { label: "Delete folder", icon: Trash2, tone: "danger", separated: true, onSelect: onDelete },
        ]}
      />
    </div>
  );
}

function FolderGrid({ folders, counts, onOpen, onNew }: { folders: { id: string; name: string }[]; counts: Map<string, number>; onOpen: (id: string) => void; onNew: () => void }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 wide:grid-cols-4" aria-label="Folders">
      {folders.map((f) => {
        const n = counts.get(f.id) ?? 0;
        return (
          <li key={f.id} className="min-w-0">
            <button type="button" onClick={() => onOpen(f.id)} className="pressable flex w-full min-w-0 items-center gap-3 rounded-lg bg-surface px-3 py-3 text-left ring-1 ring-line hover:ring-line-strong">
              <Folder className="size-6 shrink-0 text-folder" strokeWidth={1.5} aria-hidden="true" />
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{f.name}</span>
                <span className="micro-label">{n === 1 ? "1 file" : `${n} files`}</span>
              </span>
            </button>
          </li>
        );
      })}
      <li className="min-w-0">
        <button type="button" onClick={onNew} className="pressable flex w-full items-center gap-3 rounded-lg border border-dashed border-line-strong px-3 py-3 text-left text-sm text-muted hover:bg-surface-2 hover:text-fg">
          <FolderPlus className="size-6 shrink-0" strokeWidth={1.5} aria-hidden="true" />
          New folder
        </button>
      </li>
    </ul>
  );
}

const TOP = "__top";

function MoveSheet({ file, folders, onClose, onMove, onNewFolder }: { file: LibraryFile | null; folders: { id: string; name: string }[]; onClose: () => void; onMove: (f: LibraryFile, to: string | null) => void; onNewFolder: () => void }) {
  return (
    <Sheet open={!!file} onClose={onClose} title="Move to folder" description={file ? file.name : undefined}>
      {file ? (
        <div className="flex flex-col gap-2 pb-2">
          <ChoiceList
            label="Folder"
            value={file.folderId ?? TOP}
            choices={[{ value: TOP, label: "Top level", hint: "Not in a folder" }, ...folders.map((f) => ({ value: f.id, label: f.name, icon: Folder }))]}
            onChange={(v) => onMove(file, v === TOP ? null : v)}
          />
          <Button variant="ghost" className="self-start" onClick={onNewFolder}>
            <FolderPlus className="size-4" aria-hidden="true" /> New folder
          </Button>
        </div>
      ) : null}
    </Sheet>
  );
}

function NewFolderSheet({ open, pending, onClose, onCreate }: { open: boolean; pending: boolean; onClose: () => void; onCreate: (name: string) => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="New folder">
      {open ? <NewFolderForm pending={pending} onClose={onClose} onCreate={onCreate} /> : null}
    </Sheet>
  );
}

function NewFolderForm({ pending, onClose, onCreate }: { pending: boolean; onClose: () => void; onCreate: (name: string) => void }) {
  const [name, setName] = useState("");
  const input = useRef<HTMLInputElement>(null);
  // After the sheet has opened (and moved focus into itself), the name field takes it.
  useEffect(() => {
    const t = setTimeout(() => input.current?.focus(), 50);
    return () => clearTimeout(t);
  }, []);
  return (
    <form
      className="flex flex-col gap-4 pb-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return;
        onCreate(name.trim());
        setName("");
      }}
    >
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">Name</span>
        <input ref={input} className={field} value={name} maxLength={80} placeholder="Receipts, Designs, Papers…" onChange={(e) => setName(e.target.value)} />
      </label>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="primary" loading={pending} disabled={!name.trim()}>Create</Button>
      </div>
    </form>
  );
}
