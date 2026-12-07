import { useState } from "react";
import { Check, LibraryBig, SearchX } from "lucide-react";
import type { LibraryFile } from "@superskill/protocol";
import { cx } from "../../../shared/lib/cx";
import { toast } from "../../../shared/toast/toast";
import { Button } from "../../../shared/ui/Button";
import { EmptyState } from "../../../shared/ui/EmptyState";
import { SearchField } from "../../../shared/ui/SearchField";
import { Sheet } from "../../../shared/ui/Sheet";
import { Skeleton } from "../../../shared/ui/Skeleton";
import { FileIcon } from "../../code/fileIcons";
import { fileSize } from "../../hub/useHub";
import { attachmentsStore, MAX_LIBRARY_FILES } from "../../vision/attachmentsStore";
import { visibleFiles } from "../filter";
import { attachToNextMessage, useLibrary, useLibraryPreview } from "../useLibrary";

/** "From Library" in the composer: pick files from your Library to send with the next message. */
export function LibraryPicker({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Add from Library" description="Pictures are shown to Jarvis, text is given to it to read, other files by their place on the hub.">
      {open ? <PickerBody onClose={onClose} /> : null}
    </Sheet>
  );
}

function PickerBody({ onClose }: { onClose: () => void }) {
  const lib = useLibrary();
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const already = new Set(attachmentsStore.get().flatMap((a) => (a.library ? [a.library.id] : [])));
  const room = MAX_LIBRARY_FILES - already.size;
  const files = visibleFiles(lib.data?.files ?? [], { tab: "all", query: q, sort: "recent" });
  const toggle = (f: LibraryFile) => {
    if (already.has(f.id)) return;
    setPicked((p) => (p.includes(f.id) ? p.filter((x) => x !== f.id) : p.length >= room ? (toast(`Up to ${MAX_LIBRARY_FILES} Library files per message`, "danger"), p) : [...p, f.id]));
  };
  const add = () => {
    const byId = new Map((lib.data?.files ?? []).map((f) => [f.id, f]));
    let n = 0;
    for (const id of picked) {
      const f = byId.get(id);
      if (f && attachToNextMessage(f)) n += 1;
    }
    if (n) toast(n === 1 ? "File added to your message" : `${n} files added to your message`, "success");
    onClose();
  };
  return (
    <div className="flex min-h-0 flex-col gap-3 px-5 pt-2 pb-5">
      <SearchField label="Search your Library" placeholder="Search files" value={q} onChange={setQ} />
      <div className="max-h-[50dvh] min-h-40 overflow-y-auto">
        {lib.isPending ? (
          <Skeleton className="h-40 rounded-lg" />
        ) : files.length === 0 ? (
          q.trim() ? <EmptyState icon={SearchX} title={`Nothing matches “${q.trim()}”`} compact /> : <EmptyState icon={LibraryBig} title="Your Library is empty" compact>Add files on the Library page, or attach a picture in a chat.</EmptyState>
        ) : (
          <ul className="flex flex-col" aria-label="Library files">
            {files.map((f) => (
              <li key={f.id}>
                <PickRow f={f} on={picked.includes(f.id) || already.has(f.id)} disabled={already.has(f.id)} onToggle={() => toggle(f)} />
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex items-center justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button variant="primary" disabled={!picked.length} onClick={add}>
          {picked.length > 1 ? `Add ${picked.length} files` : "Add"}
        </Button>
      </div>
    </div>
  );
}

function PickRow({ f, on, disabled, onToggle }: { f: LibraryFile; on: boolean; disabled: boolean; onToggle: () => void }) {
  const url = useLibraryPreview(f);
  return (
    <button type="button" role="checkbox" aria-checked={on} aria-disabled={disabled} onClick={onToggle} className={cx("pressable flex min-h-14 w-full items-center gap-3 rounded-md px-2 py-2 text-left hover:bg-surface-2 pointer-fine:min-h-11", disabled && "opacity-60")}>
      <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-md bg-surface-2 ring-1 ring-line/60">
        {url ? <img src={url} alt="" className="size-full object-cover" /> : <FileIcon name={f.name} className="size-5" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{f.name}</span>
        <span className="micro-label tabular-nums">{fileSize(f.size)}{disabled ? " · already added" : ""}</span>
      </span>
      <span aria-hidden="true" className={cx("flex size-5 shrink-0 items-center justify-center rounded-full ring-1", on ? "bg-primary text-primary-fg ring-primary" : "ring-line-strong")}>
        {on ? <Check className="size-3.5" strokeWidth={2.5} /> : null}
      </span>
    </button>
  );
}
