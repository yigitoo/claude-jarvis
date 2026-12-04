import { useSyncExternalStore } from "react";
import type { AgentId, TaskMode } from "@superskill/protocol";

export type Theme = "system" | "light" | "dark";
export interface Settings {
  theme: Theme;
  /** Read finished results aloud with speechSynthesis. Off by default. */
  speakResults: boolean;
  /** "auto" follows the device language. */
  voiceLang: "auto" | "en-US" | "tr-TR";
  haptics: boolean;
  workspaceId: string | null;
  mode: TaskMode;
  agent: AgentId | null;
}

const KEY = "jarvis.settings";
const defaults: Settings = {
  theme: "system",
  speakResults: false,
  voiceLang: "auto",
  haptics: true,
  workspaceId: null,
  mode: "build",
  agent: null,
};

let state: Settings = load();
const listeners = new Set<() => void>();

function load(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...defaults, ...(JSON.parse(raw) as Partial<Settings>) };
  } catch {
    /* ignore */
  }
  return defaults;
}

export function getSettings(): Settings {
  return state;
}

export function updateSettings(patch: Partial<Settings>): void {
  state = { ...state, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* ignore */
  }
  listeners.forEach((l) => l());
}

export function useSettings(): Settings {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}

/** Apply the theme to <html> and the theme-color meta (status bar on mobile). */
export function applyTheme(theme: Theme): void {
  const root = document.documentElement;
  if (theme === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", theme);
}

export function speechLang(s: Settings): string {
  if (s.voiceLang !== "auto") return s.voiceLang;
  return navigator.language || "en-US";
}
