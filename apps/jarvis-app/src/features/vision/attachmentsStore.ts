import type { Attachment } from "@superskill/protocol";
import { createStore } from "../../shared/lib/createStore";

/** Snapshots waiting to go out with the next task ("Look at this"). Protocol max is 4. */
export const MAX_ATTACHMENTS = 4;

/** A text file the user picked: its contents go into the message itself. */
export interface PendingFile {
  name: string;
  size: number;
  text: string;
}

export interface PendingAttachment {
  id: string;
  /** An image the agent sees (camera snapshot or uploaded picture). */
  attachment?: Attachment;
  /** Object URL for the thumbnail; revoked on removal. */
  previewUrl?: string;
  file?: PendingFile;
}

/** Text files are inlined into the prompt; keep that bounded. */
export const MAX_FILE_CHARS = 60_000;

/** The prompt plus every attached text file as a fenced block the agent can read. */
export function withFiles(prompt: string, items: PendingAttachment[]): string {
  const files = items.flatMap((a) => (a.file ? [a.file] : []));
  if (!files.length) return prompt;
  const blocks = files.map((f) => `<file name="${f.name.replace(/"/g, "")}">\n${f.text}\n</file>`);
  return `${prompt}\n\nAttached files:\n${blocks.join("\n\n")}`;
}

export const attachmentsStore = createStore<PendingAttachment[]>([]);

export function addAttachment(item: PendingAttachment): void {
  attachmentsStore.set((list) => [...list, item].slice(-MAX_ATTACHMENTS));
}

export function removeAttachment(id: string): void {
  const removed = attachmentsStore.get().find((a) => a.id === id);
  if (removed?.previewUrl) URL.revokeObjectURL(removed.previewUrl);
  attachmentsStore.set((list) => list.filter((a) => a.id !== id));
}

export function clearAttachments(): void {
  attachmentsStore.get().forEach((a) => a.previewUrl && URL.revokeObjectURL(a.previewUrl));
  attachmentsStore.set([]);
}
