import type { AgentId, TaskMode } from "@superskill/protocol";
import { createStore } from "../../shared/lib/createStore";
import { readJson, writeJson } from "../../shared/lib/storage";

export type Theme = "system" | "light" | "dark";
export type VoiceLang = "auto" | "en-US" | "tr-TR";

export interface Settings {
  theme: Theme;
  /** Read finished results aloud with speechSynthesis. Off by default. */
  speakResults: boolean;
  /** "auto" follows the device language. */
  voiceLang: VoiceLang;
  /** Hands-free: listen for "Jarvis, ..." while the app is open. Off by default. */
  wakeWord: boolean;
  haptics: boolean;
  workspaceId: string | null;
  mode: TaskMode;
  agent: AgentId | null;
}

const STORAGE_KEY = "jarvis.settings";
export const DEFAULT_SETTINGS: Settings = {
  theme: "system",
  speakResults: false,
  voiceLang: "auto",
  wakeWord: false,
  haptics: true,
  workspaceId: null,
  mode: "build",
  agent: null,
};

const store = createStore<Settings>({ ...DEFAULT_SETTINGS, ...readJson<Partial<Settings>>(STORAGE_KEY, {}) });

export const getSettings = store.get;
export const useSettings = store.use;

export function updateSettings(patch: Partial<Settings>): void {
  store.set((s) => ({ ...s, ...patch }));
  writeJson(STORAGE_KEY, store.get());
}

/** Apply the theme to <html>; "system" defers to prefers-color-scheme. */
export function applyTheme(theme: Theme): void {
  const root = document.documentElement;
  if (theme === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", theme);
}

export function speechLang(s: Pick<Settings, "voiceLang">): string {
  if (s.voiceLang !== "auto") return s.voiceLang;
  return navigator.language || "en-US";
}
