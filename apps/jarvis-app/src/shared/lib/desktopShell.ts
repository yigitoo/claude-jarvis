/** True inside the Jarvis desktop app (apps/jarvis-desktop sets window.__JARVIS_DESKTOP__). */
export const isDesktopShell = (): boolean => typeof window !== "undefined" && window.__JARVIS_DESKTOP__ !== undefined;

/** Mark <html> so the `wide:` variant applies the desktop layout at any window width. */
export function markShell(): void {
  if (isDesktopShell()) document.documentElement.dataset.shell = "desktop";
}
