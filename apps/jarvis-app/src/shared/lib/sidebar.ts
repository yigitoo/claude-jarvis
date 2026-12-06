import { createStore } from "./createStore";
import { readJson, writeJson } from "./storage";

const KEY = "jarvis.sidebar.collapsed";

/** Desktop sidebar folded away (remembered). The phone drawer ignores it. */
export const sidebarCollapsed = createStore(readJson<boolean>(KEY, false));
export function toggleSidebar(): void {
  sidebarCollapsed.set((v) => {
    writeJson(KEY, !v);
    return !v;
  });
}
