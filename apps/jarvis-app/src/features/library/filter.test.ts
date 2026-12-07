import { describe, expect, it } from "vitest";
import type { LibraryFile } from "@superskill/protocol";
import { RECENT_MAX, visibleFiles } from "./filter";

const at = (d: number) => new Date(Date.UTC(2026, 0, d)).toISOString();
const file = (id: string, over: Partial<LibraryFile> = {}): LibraryFile => ({
  id,
  name: `${id}.txt`,
  mediaType: "text/plain",
  size: 10,
  folderId: null,
  favorite: false,
  source: "upload",
  taskId: null,
  hasThumb: false,
  createdAt: at(1),
  updatedAt: at(1),
  usedAt: null,
  ...over,
});

describe("visibleFiles", () => {
  const files = [
    file("a", { createdAt: at(1), usedAt: at(9) }),
    file("b", { createdAt: at(5), name: "Photo.png", mediaType: "image/png", size: 900, favorite: true }),
    file("c", { createdAt: at(3), folderId: "f1", size: 50, name: "notes 10.md" }),
    file("d", { createdAt: at(2), folderId: "f1", name: "notes 9.md" }),
  ];

  it("orders Recent by last use, then by when it was added", () => {
    expect(visibleFiles(files, { tab: "recent", query: "", sort: "recent" }).map((f) => f.id)).toEqual(["a", "b", "c", "d"]);
  });

  it("filters tabs: favorites, images, the open folder", () => {
    expect(visibleFiles(files, { tab: "favorites", query: "", sort: "recent" }).map((f) => f.id)).toEqual(["b"]);
    expect(visibleFiles(files, { tab: "images", query: "", sort: "recent" }).map((f) => f.id)).toEqual(["b"]);
    expect(visibleFiles(files, { tab: "folders", query: "", sort: "name", folderId: "f1" }).map((f) => f.name)).toEqual(["notes 9.md", "notes 10.md"]);
    expect(visibleFiles(files, { tab: "folders", query: "", sort: "name", folderId: null })).toEqual([]);
  });

  it("searches names and types, and sorts by size or type", () => {
    expect(visibleFiles(files, { tab: "all", query: "PHOTO", sort: "recent" }).map((f) => f.id)).toEqual(["b"]);
    expect(visibleFiles(files, { tab: "all", query: "image/", sort: "recent" }).map((f) => f.id)).toEqual(["b"]);
    expect(visibleFiles(files, { tab: "all", query: "", sort: "size" }).map((f) => f.id)).toEqual(["b", "c", "a", "d"]);
    expect(visibleFiles(files, { tab: "all", query: "", sort: "type" }).map((f) => f.id)).toEqual(["d", "c", "b", "a"]);
  });

  it("keeps Recent short", () => {
    const many = Array.from({ length: RECENT_MAX + 5 }, (_, i) => file(`f${i}`));
    expect(visibleFiles(many, { tab: "recent", query: "", sort: "recent" })).toHaveLength(RECENT_MAX);
    expect(visibleFiles(many, { tab: "all", query: "", sort: "recent" })).toHaveLength(RECENT_MAX + 5);
  });
});
