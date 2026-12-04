import { createStore } from "../../shared/lib/createStore";

/** The command palette: "/" in an empty composer, "+" > Commands, the menu, or Cmd/Ctrl+K. */
export const paletteOpen = createStore(false);
export const openPalette = (): void => paletteOpen.set(true);
export const closePalette = (): void => paletteOpen.set(false);
