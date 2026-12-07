import { toast } from "../../shared/toast/toast";
import { addAttachment, attachmentsStore, MAX_ATTACHMENTS, MAX_FILE_CHARS } from "./attachmentsStore";

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

function readAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}

/** Pictures go to the agent as images; anything readable as text goes into the message. */
export async function attachFiles(files: FileList | readonly File[]): Promise<void> {
  let added = 0;
  for (const file of Array.from(files)) {
    if (attachmentsStore.get().filter((a) => !a.library).length >= MAX_ATTACHMENTS) {
      toast(`Up to ${MAX_ATTACHMENTS} attachments per message`, "danger");
      break;
    }
    const image = IMAGE_TYPES.find((t) => t === file.type);
    try {
      if (image) {
        if (file.size > MAX_IMAGE_BYTES) {
          toast(`${file.name || "The image"} is over 5 MB`, "danger");
          continue;
        }
        const dataBase64 = await readAsBase64(file);
        addAttachment({ id: crypto.randomUUID(), attachment: { kind: "image", mediaType: image, dataBase64, caption: file.name || "Pasted image" }, previewUrl: URL.createObjectURL(file) });
      } else {
        const text = await file.text();
        // A NUL byte means binary: a PDF, zip or app, which the agent can't read from here.
        if (text.includes("\u0000")) {
          toast(`${file.name} isn't a text file`, "danger", { description: "Attach images or text files like .md, .txt, .json or code." });
          continue;
        }
        if (text.length > MAX_FILE_CHARS) {
          toast(`${file.name} is too long`, "danger", { description: `Text files can be up to ${Math.round(MAX_FILE_CHARS / 1000)}k characters.` });
          continue;
        }
        addAttachment({ id: crypto.randomUUID(), file: { name: file.name, size: file.size, text } });
      }
      added += 1;
    } catch {
      toast(`Couldn't read ${file.name}`, "danger");
    }
  }
  if (added) toast(added === 1 ? "File attached" : `${added} files attached`, "success", { description: "It goes out with your next message." });
}


/** Files on the clipboard or in a drop (a screenshot copied with ⌘⌃⇧4, an image copied from a page). */
export function filesFrom(data: DataTransfer | null): File[] {
  if (!data) return [];
  const files = Array.from(data.files);
  if (files.length) return files;
  return Array.from(data.items)
    .filter((i) => i.kind === "file")
    .map((i) => i.getAsFile())
    .filter((f): f is File => f !== null);
}
