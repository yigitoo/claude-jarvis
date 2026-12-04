// Type-only: the contract lives in apps/jarvis-desktop (single source of truth); it also
// declares `window.__JARVIS_DESKTOP__`. Erased at build time, so no runtime coupling.
import type { JarvisDesktopBridge, VoiceState } from "@jarvis-desktop/bridge";

export type { JarvisDesktopBridge, VoiceState };

/** The desktop app's bridge, or undefined in a browser / installed PWA. */
export const desktopBridge = (): JarvisDesktopBridge | undefined =>
  typeof window === "undefined" ? undefined : window.__JARVIS_DESKTOP__;

/** True inside the Jarvis desktop app (apps/jarvis-desktop injects window.__JARVIS_DESKTOP__). */
export const isDesktopShell = (): boolean => desktopBridge() !== undefined;

/** True only in the desktop app's floating HUD window. */
export const isHudWindow = (): boolean => desktopBridge()?.window === "hud";

/** True only in the desktop app's voice pill window (route /voice). */
export const isVoicePillWindow = (): boolean => desktopBridge()?.window === "voice";

/** The desktop app draws the voice pill in its own window (newer apps; feature-detected). */
export const hasNativeVoicePill = (): boolean => typeof desktopBridge()?.setVoiceState === "function";

/**
 * Bridge calls are fire-and-forget: the app must keep working if the native side refuses
 * (e.g. IPC unavailable), so failures are logged, never thrown into React.
 */
export function bridgeCall(run: (bridge: JarvisDesktopBridge) => Promise<unknown>): void {
  const bridge = desktopBridge();
  if (!bridge) return;
  run(bridge).catch((error: unknown) => console.warn("Jarvis desktop bridge:", error));
}

/**
 * Mark <html> so the `wide:` variant applies the desktop layout at any window width, and
 * `mac:` can inset the title strip for the traffic lights.
 */
export function markShell(): void {
  const bridge = desktopBridge();
  if (!bridge) return;
  document.documentElement.dataset.shell = "desktop";
  document.documentElement.dataset.platform = bridge.platform;
}
