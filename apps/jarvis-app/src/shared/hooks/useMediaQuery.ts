import { useSyncExternalStore } from "react";
import { isDesktopShell } from "../lib/desktopShell";

export const DESKTOP_QUERY = "(min-width: 1024px)";
export const FINE_POINTER_QUERY = "(pointer: fine)";

export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (cb) => {
      const mql = window.matchMedia(query);
      mql.addEventListener("change", cb);
      return () => mql.removeEventListener("change", cb);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

export const prefersFinePointer = (): boolean => window.matchMedia(FINE_POINTER_QUERY).matches;

/** Desktop layout: wide viewport, or always inside the desktop shell (mirrors the CSS `wide:` variant). */
export function useIsWide(): boolean {
  return useMediaQuery(DESKTOP_QUERY) || isDesktopShell();
}
