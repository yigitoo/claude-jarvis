import { afterEach, describe, expect, it } from "vitest";
import { addAttachment, addLibraryFile, attachmentsStore, clearAttachments, libraryIdsOf, MAX_ATTACHMENTS, MAX_LIBRARY_FILES } from "./attachmentsStore";

const lib = (id: string) => ({ id, name: `${id}.pdf`, mediaType: "application/pdf", size: 10 });
const text = (n: number) => ({ id: `t${n}`, file: { name: `${n}.txt`, size: 1, text: "x" } });

afterEach(() => clearAttachments());

describe("Library files on the next message", () => {
  it("adds each file once, up to its own limit, beside the images and text files", () => {
    for (let i = 0; i < MAX_ATTACHMENTS; i++) addAttachment(text(i));
    expect(addLibraryFile(lib("a"))).toBe(true);
    expect(addLibraryFile(lib("a"))).toBe(false);
    for (let i = 1; i < MAX_LIBRARY_FILES; i++) expect(addLibraryFile(lib(`l${i}`))).toBe(true);
    expect(addLibraryFile(lib("one-too-many"))).toBe(false);
    const items = attachmentsStore.get();
    expect(items.filter((a) => a.file)).toHaveLength(MAX_ATTACHMENTS);
    expect(libraryIdsOf(items)).toHaveLength(MAX_LIBRARY_FILES);
    expect(libraryIdsOf(items)[0]).toBe("a");
  });
});
