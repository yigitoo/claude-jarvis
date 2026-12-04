/// <reference types="vite/client" />

declare const __APP_VERSION__: string;

interface Window {
  /** Set by the Jarvis desktop shell (apps/jarvis-desktop) before the app loads. */
  __JARVIS_DESKTOP__?: { platform?: string; version?: string };
}
