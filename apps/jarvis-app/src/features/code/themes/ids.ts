/**
 * Editor colour themes by id, with what the picker shows. No CodeMirror here: the settings store
 * imports this, and the themes themselves load with the Code screen (themes/index.ts).
 */
export const EDITOR_THEMES = [
  { id: "jarvis", label: "Jarvis", dark: null, swatch: ["var(--code-bg)", "var(--signal)", "var(--code-string)", "var(--fg)"] },
  { id: "gruvbox-dark", label: "Gruvbox Dark", dark: true, swatch: ["#282828", "#fb4934", "#b8bb26", "#fabd2f"] },
  { id: "gruvbox-light", label: "Gruvbox Light", dark: false, swatch: ["#fbf1c7", "#9d0006", "#79740e", "#b57614"] },
  { id: "vscode-dark", label: "VS Code Dark+", dark: true, swatch: ["#1e1e1e", "#569cd6", "#ce9178", "#dcdcaa"] },
  { id: "vscode-light", label: "VS Code Light+", dark: false, swatch: ["#ffffff", "#0000ff", "#a31515", "#795e26"] },
  { id: "one-dark", label: "One Dark", dark: true, swatch: ["#282c34", "#c678dd", "#98c379", "#61afef"] },
  { id: "dracula", label: "Dracula", dark: true, swatch: ["#282a36", "#ff79c6", "#f1fa8c", "#50fa7b"] },
  { id: "nord", label: "Nord", dark: true, swatch: ["#2e3440", "#81a1c1", "#a3be8c", "#88c0d0"] },
  { id: "tokyo-night", label: "Tokyo Night", dark: true, swatch: ["#1a1b26", "#bb9af7", "#9ece6a", "#7aa2f7"] },
  { id: "solarized-dark", label: "Solarized Dark", dark: true, swatch: ["#002b36", "#859900", "#2aa198", "#268bd2"] },
  { id: "solarized-light", label: "Solarized Light", dark: false, swatch: ["#fdf6e3", "#859900", "#2aa198", "#268bd2"] },
  { id: "github-dark", label: "GitHub Dark", dark: true, swatch: ["#0d1117", "#ff7b72", "#a5d6ff", "#d2a8ff"] },
  { id: "github-light", label: "GitHub Light", dark: false, swatch: ["#ffffff", "#cf222e", "#0a3069", "#8250df"] },
] as const;

export type EditorThemeId = (typeof EDITOR_THEMES)[number]["id"];
/** "auto" follows the app's light/dark mode with the chosen dark and light themes. */
export type EditorThemeChoice = EditorThemeId | "auto";

export const EDITOR_THEME_IDS: readonly EditorThemeId[] = EDITOR_THEMES.map((t) => t.id);

export function isEditorThemeId(v: unknown): v is EditorThemeId {
  return typeof v === "string" && (EDITOR_THEME_IDS as readonly string[]).includes(v);
}

/** The theme to show: the choice itself, or under "auto" the dark or light pick. */
export function resolveEditorTheme(choice: EditorThemeChoice, appDark: boolean, darkPick: EditorThemeId, lightPick: EditorThemeId): EditorThemeId {
  if (choice !== "auto") return choice;
  return appDark ? darkPick : lightPick;
}
