import { LibraryBig, X } from "lucide-react";
import { FileIcon } from "../../code/fileIcons";
import { attachmentsStore, removeAttachment } from "../../vision/attachmentsStore";

const kb = (n: number) => (n < 1024 ? `${n} B` : `${Math.round(n / 1024)} KB`);

/** What goes out with the next message: image thumbnails and text-file chips. */
export function AttachmentTray() {
  const items = attachmentsStore.use();
  if (items.length === 0) return null;
  return (
    <ul aria-label="Attachments" className="flex flex-wrap gap-2 px-2 pt-1.5 pb-1">
      {items.map((a) => (
        <li key={a.id} className="jv-pop relative">
          {a.library ? (
            <div className="flex h-14 max-w-56 items-center gap-2.5 rounded-md bg-surface-2 py-2 pr-4 pl-3 ring-1 ring-line">
              <FileIcon name={a.library.name} className="size-5" />
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-sm text-fg">{a.library.name}</span>
                <span className="flex items-center gap-1 text-xs text-subtle tabular-nums">
                  <LibraryBig className="size-3" aria-hidden="true" /> Library · {kb(a.library.size)}
                </span>
              </span>
            </div>
          ) : a.file ? (
            <div className="flex h-14 max-w-56 items-center gap-2.5 rounded-md bg-surface-2 py-2 pr-4 pl-3 ring-1 ring-line">
              <FileIcon name={a.file.name} className="size-5" />
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-sm text-fg">{a.file.name}</span>
                <span className="text-xs text-subtle tabular-nums">{kb(a.file.size)}</span>
              </span>
            </div>
          ) : (
            <img src={a.previewUrl} alt={a.attachment?.caption ?? "Camera snapshot"} className="size-14 rounded-md object-cover" />
          )}
          <button
            type="button"
            onClick={() => removeAttachment(a.id)}
            aria-label={`Remove ${a.library?.name ?? a.file?.name ?? "image"}`}
            className="absolute -top-2 -right-2 inline-flex size-6 items-center justify-center rounded-full bg-surface-3 text-fg shadow-float"
          >
            <X className="size-3" aria-hidden="true" />
          </button>
        </li>
      ))}
    </ul>
  );
}
