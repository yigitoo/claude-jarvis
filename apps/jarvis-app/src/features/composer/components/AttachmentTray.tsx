import { X } from "lucide-react";
import { attachmentsStore, removeAttachment } from "../../vision/attachmentsStore";

/** Thumbnails of snapshots that will go out with the next message. */
export function AttachmentTray() {
  const items = attachmentsStore.use();
  if (items.length === 0) return null;
  return (
    <ul aria-label="Attached images" className="flex gap-2 px-3 pt-3">
      {items.map((a) => (
        <li key={a.id} className="relative">
          <img src={a.previewUrl} alt={a.attachment.caption ?? "Camera snapshot"} className="size-14 rounded-md border border-line object-cover" />
          <button
            type="button"
            onClick={() => removeAttachment(a.id)}
            aria-label="Remove image"
            className="absolute -top-2 -right-2 inline-flex size-6 items-center justify-center rounded-full border border-line bg-surface text-muted shadow-pop hover:text-fg"
          >
            <X className="size-3" aria-hidden="true" />
          </button>
        </li>
      ))}
    </ul>
  );
}
