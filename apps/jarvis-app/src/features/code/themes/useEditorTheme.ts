import { useMediaQuery } from "../../../shared/hooks/useMediaQuery";
import { useSettings } from "../../settings/store";
import { resolveEditorTheme, type EditorThemeId } from "./ids";

/** The editor theme to show now: the chosen one, or under Auto the pick for the app's mode. */
export function useEditorTheme(): EditorThemeId {
  const { theme, editorTheme, editorThemeDark, editorThemeLight } = useSettings();
  const systemDark = useMediaQuery("(prefers-color-scheme: dark)");
  const appDark = theme === "dark" || (theme === "system" && systemDark);
  return resolveEditorTheme(editorTheme, appDark, editorThemeDark, editorThemeLight);
}
