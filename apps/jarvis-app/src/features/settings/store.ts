import type { AgentId, TaskMode } from "@superskill/protocol";
import { createStore } from "../../shared/lib/createStore";
import { readJson, writeJson } from "../../shared/lib/storage";

export type Theme = "system" | "light" | "dark";
/** Accent colour themes: each swaps the signal tokens in styles.css via data-accent on <html>. */
export const ACCENTS = ["ember", "arc", "violet", "emerald", "crimson", "mono"] as const;
export type Accent = (typeof ACCENTS)[number];
export type VoiceLang = "auto" | "en-US" | "tr-TR";
/** How Jarvis talks back: not at all, with this device's voices, or with Kokoro on the computer. */
export type SpeakReplies = "off" | "browser" | "kokoro";

export interface Settings {
  theme: Theme;
  /** Accent colour; "ember" is the brand default. */
  accent: Accent;
  /** Also read results of typed tasks aloud (voice turns follow speakReplies). Off by default. */
  speakResults: boolean;
  /** Spoken replies to voice turns. Kokoro falls back to the browser voice for languages it lacks. */
  speakReplies: SpeakReplies;
  /** Chosen browser voice (voiceURI) per base language ("tr", "en"); missing = best available. */
  browserVoices: Record<string, string>;
  /** Kokoro voice id ("bm_george"); null = the computer's default. */
  kokoroVoice: string | null;
  /** Speaking rate, 1 = normal (0.5..2, the protocol's TtsSpeed range). */
  speechRate: number;
  /** "auto" follows the device language. */
  voiceLang: VoiceLang;
  /** Hands-free: listen for "Jarvis, ..." while the app is open. Off by default. */
  wakeWord: boolean;
  haptics: boolean;
  workspaceId: string | null;
  mode: TaskMode;
  agent: AgentId | null;
  /** Sidebar places kept in view (hrefs); the rest sit under "More". */
  pinnedNav: string[];
}

const STORAGE_KEY = "jarvis.settings";
export const DEFAULT_SETTINGS: Settings = {
  theme: "system",
  accent: "ember",
  speakResults: false,
  speakReplies: "kokoro",
  browserVoices: {},
  kokoroVoice: null,
  speechRate: 1,
  voiceLang: "auto",
  wakeWord: false,
  haptics: true,
  workspaceId: null,
  mode: "build",
  agent: null,
  pinnedNav: ["/projects", "/artifacts"],
};

/** Bumped when a default changes for people who never chose: stored settings below it are migrated. */
const SETTINGS_VERSION = 3;

/**
 * v2: Jarvis speaks with its own voice (Kokoro). "browser" was the old default, not a choice.
 * v3: accent themes. Older settings have none and get Ember; an accent this build doesn't know
 * (a newer build's, or a typo) falls back to Ember too instead of leaving the app without a signal.
 */
export function migrateSettings(stored: Partial<Settings> & { version?: number }): Partial<Settings> {
  const { version = 1, ...rest } = stored;
  if (version < 2 && rest.speakReplies === "browser") rest.speakReplies = "kokoro";
  if (!isAccent(rest.accent)) rest.accent = "ember";
  return rest;
}

export function isAccent(value: unknown): value is Accent {
  return typeof value === "string" && (ACCENTS as readonly string[]).includes(value);
}

const store = createStore<Settings>({ ...DEFAULT_SETTINGS, ...migrateSettings(readJson<Partial<Settings> & { version?: number }>(STORAGE_KEY, {})) });

export const getSettings = store.get;
export const useSettings = store.use;

export function updateSettings(patch: Partial<Settings>): void {
  store.set((s) => ({ ...s, ...patch }));
  writeJson(STORAGE_KEY, { ...store.get(), version: SETTINGS_VERSION });
}

/**
 * Runs a theme change with transitions off for one frame. WebKit doesn't restyle a transitioning
 * `color: light-dark(...)` when color-scheme flips, so rows with a color transition (pressable)
 * kept the old theme's text: near-white labels on a light sidebar.
 */
function withoutTransitions(change: () => void): void {
  const root = document.documentElement;
  root.setAttribute("data-theme-switching", "");
  change();
  void root.offsetHeight; // commit the new colors before transitions come back
  requestAnimationFrame(() => requestAnimationFrame(() => root.removeAttribute("data-theme-switching")));
}

let systemListener: ((e: MediaQueryListEvent) => void) | null = null;

/** Apply the theme to <html>; "system" defers to prefers-color-scheme. */
export function applyTheme(theme: Theme): void {
  const root = document.documentElement;
  withoutTransitions(() => {
    if (theme === "system") root.removeAttribute("data-theme");
    else root.setAttribute("data-theme", theme);
  });
  // The OS switching light/dark under "system" hits the same WebKit bug.
  if (!systemListener && typeof matchMedia === "function") {
    systemListener = () => withoutTransitions(() => undefined);
    matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", systemListener);
  }
}

/** Apply the accent to <html>; Ember is the stylesheet's default, so it clears the attribute. */
export function applyAccent(accent: Accent): void {
  const root = document.documentElement;
  withoutTransitions(() => {
    if (accent === "ember") root.removeAttribute("data-accent");
    else root.setAttribute("data-accent", accent);
  });
}

export function speechLang(s: Pick<Settings, "voiceLang">): string {
  if (s.voiceLang !== "auto") return s.voiceLang;
  return navigator.language || "en-US";
}
