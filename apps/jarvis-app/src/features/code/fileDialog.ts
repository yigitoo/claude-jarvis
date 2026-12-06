import { createStore } from "../../shared/lib/createStore";

/** The file open in the popup editor/viewer, from anywhere in the app (a chat's @mention, a path in a reply). */
export const fileDialog = createStore<{ workspaceId: string; path: string } | null>(null);

export function openFileDialog(workspaceId: string, path: string): void {
  fileDialog.set(() => ({ workspaceId, path: path.replace(/^\.\/+/, "").replace(/\/+$/, "") }));
}

export function closeFileDialog(): void {
  fileDialog.set(() => null);
}

/**
 * A path an agent wrote in a reply ("src/app.ts", "./docs/plan.md"): a file name with an
 * extension, maybe under folders. Not a URL, not a command, not a version number.
 */
export function looksLikePath(text: string): boolean {
  const t = text.trim();
  if (t.length > 200 || /\s|^[a-z]+:\/\/|^-|[<>|*?"'`]/i.test(t)) return false;
  return /^(\.\/)?([\w@.-]+\/)*[\w@-][\w@.-]*\.[A-Za-z][\w]{0,7}$/.test(t) && !/^\d+(\.\d+)+$/.test(t);
}
