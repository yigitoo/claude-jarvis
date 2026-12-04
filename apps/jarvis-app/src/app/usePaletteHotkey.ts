import { useEffect } from "react";
import { openPalette } from "../features/palette/paletteStore";

/** Cmd/Ctrl+K opens the command palette from anywhere. */
export function usePaletteHotkey(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        openPalette();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
