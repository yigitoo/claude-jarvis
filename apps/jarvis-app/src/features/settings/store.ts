import { ClaudeEffortSchema, ClaudeModelSchema, DEFAULT_CLAUDE_EFFORT, DEFAULT_CLAUDE_MODEL, type AgentId, type ClaudeEffort, type TaskMode } from "@superskill/protocol";
import { createStore } from "../../shared/lib/createStore";
import { readJson, writeJson } from "../../shared/lib/storage";
import { EDITOR_THEMES, isEditorThemeId, type EditorThemeChoice, type EditorThemeId } from "../code/themes/ids";

export type Theme = "system" | "light" | "dark";
/** Accent colour themes: each swaps the signal tokens in styles.css via data-accent on <html>. */
export const ACCENTS = ["ember", "arc", "violet", "emerald", "crimson", "mono"] as const;
export type Accent = (typeof ACCENTS)[number];
/** The chat's reading font: the system face, a serif, a rounded face or monospace. No downloads. */
export const CHAT_FONTS = ["system", "serif", "rounded", "mono"] as const;
export type ChatFont = (typeof CHAT_FONTS)[number];
export const CHAT_LEADINGS = ["tight", "normal", "relaxed"] as const;
export type ChatLeading = (typeof CHAT_LEADINGS)[number];
/** Chat text size as a percent of the body size; the slider's bounds. */
export const CHAT_SIZE_MIN = 85;
export const CHAT_SIZE_MAX = 140;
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
  /** Chat text: font, size (percent of the body size) and line spacing. */
  chatFont: ChatFont;
  chatSize: number;
  chatLeading: ChatLeading;
  /** Code editor colours: a named theme, or "auto" (the dark or light pick, following the app). */
  editorTheme: EditorThemeChoice;
  editorThemeDark: EditorThemeId;
  editorThemeLight: EditorThemeId;
  /** Show the "## Digest" section (decisions, files, follow-ups) under replies. Memory keeps it either way. */
  showDigest: boolean;
  /** Claude model new tasks run on (an id or alias); Opus 5.5 by default. */
  claudeModel: string;
  /** How hard Claude thinks before answering; medium keeps replies quick. */
  claudeEffort: ClaudeEffort;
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
  pinnedNav: ["/projects", "/artifacts", "/library", "/hub"],
  chatFont: "system",
  chatSize: 100,
  chatLeading: "normal",
  editorTheme: "jarvis",
  editorThemeDark: "gruvbox-dark",
  editorThemeLight: "gruvbox-light",
  showDigest: false,
  claudeModel: DEFAULT_CLAUDE_MODEL,
  claudeEffort: DEFAULT_CLAUDE_EFFORT,
};

/** Bumped when a default changes for people who never chose: stored settings below it are migrated. */
const SETTINGS_VERSION = 5;

/**
 * v2: Jarvis speaks with its own voice (Kokoro). "browser" was the old default, not a choice.
 * v3: accent themes. Older settings have none and get Ember; an accent this build doesn't know
 * (a newer build's, or a typo) falls back to Ember too instead of leaving the app without a signal.
 * v4: the Hub is new, so it is pinned in the sidebar for everyone once (unpinning it afterwards sticks).
 * v5: the Library is new: pinned once, the same way.
 */
export function migrateSettings(stored: Partial<Settings> & { version?: number }): Partial<Settings> {
  const { version = 1, ...rest } = stored;
  if (version < 2 && rest.speakReplies === "browser") rest.speakReplies = "kokoro";
  if (!isAccent(rest.accent)) rest.accent = "ember";
  if (version < 4 && rest.pinnedNav && !rest.pinnedNav.includes("/hub")) rest.pinnedNav = [...rest.pinnedNav, "/hub"];
  if (version < 5 && rest.pinnedNav && !rest.pinnedNav.includes("/library")) rest.pinnedNav = [...rest.pinnedNav, "/library"];
  // Chat text values from a newer build or a hand edit fall back to the defaults.
  if (rest.chatFont !== undefined && !(CHAT_FONTS as readonly string[]).includes(rest.chatFont)) delete rest.chatFont;
  if (rest.chatLeading !== undefined && !(CHAT_LEADINGS as readonly string[]).includes(rest.chatLeading)) delete rest.chatLeading;
  if (rest.chatSize !== undefined && !(typeof rest.chatSize === "number" && rest.chatSize >= CHAT_SIZE_MIN && rest.chatSize <= CHAT_SIZE_MAX)) delete rest.chatSize;
  // Editor themes a newer build added (or a typo) fall back to the defaults.
  if (rest.editorTheme !== undefined && rest.editorTheme !== "auto" && !isEditorThemeId(rest.editorTheme)) delete rest.editorTheme;
  if (rest.editorThemeDark !== undefined && !isEditorThemeId(rest.editorThemeDark)) delete rest.editorThemeDark;
  if (rest.editorThemeLight !== undefined && !isEditorThemeId(rest.editorThemeLight)) delete rest.editorThemeLight;
  // A model id or effort this build can't send falls back to the defaults.
  if (rest.claudeModel !== undefined && !ClaudeModelSchema.safeParse(rest.claudeModel).success) delete rest.claudeModel;
  if (rest.claudeEffort !== undefined && !ClaudeEffortSchema.safeParse(rest.claudeEffort).success) delete rest.claudeEffort;
  return rest;
}

export function isAccent(value: unknown): value is Accent {
  return typeof value === "string" && (ACCENTS as readonly string[]).includes(value);
}

const store = createStore<Settings>({ ...DEFAULT_SETTINGS, ...migrateSettings(readJson<Partial<Settings> & { version?: number }>(STORAGE_KEY, {})) });

export const getSettings = store.get;
export const useSettings = store.use;
export const subscribeSettings = store.subscribe;
/** Whether this device had saved settings before this start (a fresh install or address has none). */
export const hadSavedSettings = readJson<Record<string, unknown> | null>(STORAGE_KEY, null) !== null;

/**
 * The settings that follow you to every device (kept on the hub). The rest belong to the device:
 * its voices, wake word, haptics and the project it is on.
 */
export const SYNCED_KEYS = [
  "theme", "accent", "speakResults", "speakReplies", "kokoroVoice", "speechRate", "voiceLang", "mode", "agent",
  "pinnedNav", "chatFont", "chatSize", "chatLeading", "editorTheme", "editorThemeDark", "editorThemeLight", "showDigest",
  "claudeModel", "claudeEffort",
] as const satisfies readonly (keyof Settings)[];

export function syncedSettings(s: Settings): Record<string, unknown> {
  const out: Record<string, unknown> = { version: SETTINGS_VERSION };
  for (const k of SYNCED_KEYS) out[k] = s[k];
  return out;
}

/** Listeners told when the user changes a setting that syncs (not when the hub's copy is applied). */
const syncedEdits = new Set<() => void>();
export function onSyncedEdit(l: () => void): () => void {
  syncedEdits.add(l);
  return () => void syncedEdits.delete(l);
}

export function updateSettings(patch: Partial<Settings>): void {
  const before = store.get();
  store.set((s) => ({ ...s, ...patch }));
  writeJson(STORAGE_KEY, { ...store.get(), version: SETTINGS_VERSION });
  if (SYNCED_KEYS.some((k) => k in patch && JSON.stringify(patch[k]) !== JSON.stringify(before[k]))) syncedEdits.forEach((l) => l());
}

/**
 * Takes the hub's copy of the synced settings (from another device of yours) and applies it at
 * once: theme, accent and chat text included. Unknown or invalid values fall back as in a migration.
 */
export function applySyncedSettings(remote: Record<string, unknown>): void {
  const clean = migrateSettings({ ...(remote as Partial<Settings>), version: typeof remote.version === "number" ? remote.version : SETTINGS_VERSION });
  const patch: Partial<Settings> = {};
  for (const k of SYNCED_KEYS) if (k in clean) (patch as Record<string, unknown>)[k] = clean[k];
  const before = store.get();
  store.set((s) => ({ ...s, ...patch }));
  writeJson(STORAGE_KEY, { ...store.get(), version: SETTINGS_VERSION });
  const after = store.get();
  if (typeof document === "undefined") return;
  if (after.theme !== before.theme) applyTheme(after.theme);
  if (after.accent !== before.accent) applyAccent(after.accent);
  applyChatText(after);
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

/**
 * The settings a pick in the editor theme picker changes. A light theme (Gruvbox Light, Light+,
 * Solarized Light, GitHub Light) turns the app light, a dark one dark, so the editor and the app
 * around it match. Jarvis follows the app already and Auto follows it the other way round: neither
 * touches the app's mode.
 */
export function editorThemePatch(choice: EditorThemeChoice): Partial<Settings> {
  const dark = choice === "auto" ? null : (EDITOR_THEMES.find((t) => t.id === choice)?.dark ?? null);
  return dark === null ? { editorTheme: choice } : { editorTheme: choice, theme: dark ? "dark" : "light" };
}

/** Saves an editor theme pick and applies the app mode it implies at once. */
export function pickEditorTheme(choice: EditorThemeChoice): void {
  const before = store.get().theme;
  const patch = editorThemePatch(choice);
  updateSettings(patch);
  if (patch.theme && patch.theme !== before) applyTheme(patch.theme);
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

const CHAT_FONT_STACKS: Record<ChatFont, string | null> = {
  system: null,
  serif: '"New York", ui-serif, "Iowan Old Style", Charter, Georgia, serif',
  rounded: 'ui-rounded, "SF Pro Rounded", "Nunito", system-ui, sans-serif',
  mono: "var(--font-mono)",
};
const CHAT_LEADING_RATIO: Record<ChatLeading, number> = { tight: 1.35, normal: 1.53, relaxed: 1.8 };

/** The CSS variables the chat reads (prose and your messages); null clears one back to the default. */
export function chatTextVars(s: Pick<Settings, "chatFont" | "chatSize" | "chatLeading">): Record<string, string | null> {
  return {
    "--chat-font": CHAT_FONT_STACKS[s.chatFont],
    "--chat-scale": s.chatSize === 100 ? null : String(s.chatSize / 100),
    "--chat-leading": s.chatLeading === "normal" ? null : String(CHAT_LEADING_RATIO[s.chatLeading]),
  };
}

/** Apply the chat text settings to <html>. */
export function applyChatText(s: Pick<Settings, "chatFont" | "chatSize" | "chatLeading">): void {
  const style = document.documentElement.style;
  for (const [name, value] of Object.entries(chatTextVars(s))) {
    if (value === null) style.removeProperty(name);
    else style.setProperty(name, value);
  }
}

export function speechLang(s: Pick<Settings, "voiceLang">): string {
  if (s.voiceLang !== "auto") return s.voiceLang;
  return navigator.language || "en-US";
}
