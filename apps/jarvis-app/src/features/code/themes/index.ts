import type { Extension } from "@codemirror/state";
import { jarvisEditorTheme } from "../theme";
import { buildTheme } from "./build";
import type { EditorThemeId } from "./ids";
import * as p from "./palettes";

const PALETTES = {
  "gruvbox-dark": p.gruvboxDark,
  "gruvbox-light": p.gruvboxLight,
  "vscode-dark": p.vscodeDark,
  "vscode-light": p.vscodeLight,
  "one-dark": p.oneDark,
  dracula: p.dracula,
  nord: p.nord,
  "tokyo-night": p.tokyoNight,
  "solarized-dark": p.solarizedDark,
  "solarized-light": p.solarizedLight,
  "github-dark": p.githubDark,
  "github-light": p.githubLight,
} as const satisfies Record<Exclude<EditorThemeId, "jarvis">, unknown>;

const cache = new Map<EditorThemeId, Extension>();

/** The CodeMirror extension (chrome + syntax colours) for a theme, built once. */
export function editorThemeExtension(id: EditorThemeId): Extension {
  let ext = cache.get(id);
  if (!ext) {
    ext = id === "jarvis" ? jarvisEditorTheme : buildTheme(PALETTES[id]);
    cache.set(id, ext);
  }
  return ext;
}

export { PALETTES };
