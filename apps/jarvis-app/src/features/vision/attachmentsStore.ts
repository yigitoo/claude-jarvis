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
  /** A file from your Library: the hub hands it to the agent (image, text or path). */
  library?: PendingLibraryFile;
}

export interface PendingLibraryFile {
  id: string;
  name: string;
  mediaType: string;
  size: number;
}

/** Library files per message (the protocol's libraryFileIds max). */
export const MAX_LIBRARY_FILES = 8;

/** The Library files waiting to go out, by id. */
export const libraryIdsOf = (items: PendingAttachment[]): string[] => items.flatMap((a) => (a.library ? [a.library.id] : []));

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
  attachmentsStore.set((list) => {
    // Library files have their own allowance; images and text files keep the old one.
    const lib = [...list.filter((a) => a.library), ...(item.library ? [item] : [])];
    const own = [...list.filter((a) => !a.library), ...(item.library ? [] : [item])];
    return [...own.slice(-MAX_ATTACHMENTS), ...lib.filter((a, i, all) => all.findIndex((b) => b.library?.id === a.library?.id) === i).slice(-MAX_LIBRARY_FILES)];
  });
}

/** Adds a Library file to the next message; false when it is already there or the message is full. */
export function addLibraryFile(file: PendingLibraryFile): boolean {
  const list = attachmentsStore.get();
  if (list.some((a) => a.library?.id === file.id)) return false;
  if (list.filter((a) => a.library).length >= MAX_LIBRARY_FILES) return false;
  addAttachment({ id: `lib:${file.id}`, library: file });
  return true;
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
