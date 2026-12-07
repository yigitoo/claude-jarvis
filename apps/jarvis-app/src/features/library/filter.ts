import type { LibraryFile } from "@superskill/protocol";

export type LibraryTab = "recent" | "favorites" | "folders" | "images" | "all";
export type LibrarySort = "recent" | "name" | "size" | "type";

const isPicture = (f: LibraryFile) => f.mediaType.startsWith("image/");
/** When it was last touched: opened or used in a chat, else added. */
export const lastTouched = (f: LibraryFile): string => (f.usedAt && f.usedAt > f.createdAt ? f.usedAt : f.createdAt);
const ext = (name: string) => (name.includes(".") ? name.slice(name.lastIndexOf(".") + 1).toLowerCase() : "");

/** Recent shows the most lately touched few; the others are whole sets. */
export const RECENT_MAX = 24;

/**
 * What one tab shows: the tab's set, narrowed by the search (name or type), in the chosen order.
 * Folders: the files of the open folder (none open = no files; the folders show instead).
 */
export function visibleFiles(files: readonly LibraryFile[], o: { tab: LibraryTab; query: string; sort: LibrarySort; folderId?: string | null }): LibraryFile[] {
  const needle = o.query.trim().toLocaleLowerCase();
  let set = files.filter((f) => {
    if (o.tab === "favorites") return f.favorite;
    if (o.tab === "images") return isPicture(f);
    if (o.tab === "folders") return !!o.folderId && f.folderId === o.folderId;
    return true;
  });
  if (needle) set = set.filter((f) => f.name.toLocaleLowerCase().includes(needle) || f.mediaType.toLocaleLowerCase().includes(needle));
  const byName = (a: LibraryFile, b: LibraryFile) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });
  const sorted = [...set].sort((a, b) => {
    switch (o.sort) {
      case "name":
        return byName(a, b);
      case "size":
        return b.size - a.size || byName(a, b);
      case "type":
        return ext(a.name).localeCompare(ext(b.name)) || byName(a, b);
      default:
        return lastTouched(b).localeCompare(lastTouched(a)) || b.id.localeCompare(a.id);
    }
  });
  return o.tab === "recent" && !needle ? sorted.slice(0, RECENT_MAX) : sorted;
}
