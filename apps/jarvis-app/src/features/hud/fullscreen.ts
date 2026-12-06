/** The full-screen HUD's route (inside the shell, so the wake word and voice keep running). */
export const FULL_HUD_ROUTE = "/hud/full";

export const isFullscreen = (): boolean => typeof document !== "undefined" && document.fullscreenElement != null;

/**
 * Asks the page to go full screen. Must run inside a click or key press; a browser or webview
 * that refuses leaves the HUD filling the window instead.
 */
export function enterFullscreen(): void {
  const el = document.documentElement;
  if (isFullscreen() || typeof el.requestFullscreen !== "function") return;
  el.requestFullscreen({ navigationUI: "hide" }).catch(() => undefined);
}

export function exitFullscreen(): void {
  if (isFullscreen()) document.exitFullscreen().catch(() => undefined);
}

/** Open the HUD from a click or key press: full screen first (it needs the gesture), then route. */
export function openFullHud(navigate: (to: string) => void): void {
  enterFullscreen();
  navigate(FULL_HUD_ROUTE);
}
