import type { Attachment } from "@superskill/protocol";
import { createStore } from "../../shared/lib/createStore";

/** Snapshots waiting to go out with the next task ("Look at this"). Protocol max is 4. */
export const MAX_ATTACHMENTS = 4;

export interface PendingAttachment {
  id: string;
  attachment: Attachment;
  /** Object URL for the thumbnail; revoked on removal. */
  previewUrl: string;
}

export const attachmentsStore = createStore<PendingAttachment[]>([]);

export function addAttachment(item: PendingAttachment): void {
  attachmentsStore.set((list) => [...list, item].slice(-MAX_ATTACHMENTS));
}

export function removeAttachment(id: string): void {
  const removed = attachmentsStore.get().find((a) => a.id === id);
  if (removed) URL.revokeObjectURL(removed.previewUrl);
  attachmentsStore.set((list) => list.filter((a) => a.id !== id));
}

export function clearAttachments(): void {
  attachmentsStore.get().forEach((a) => URL.revokeObjectURL(a.previewUrl));
  attachmentsStore.set([]);
}
