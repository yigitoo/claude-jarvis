/**
 * Contract of `window.__JARVIS_DESKTOP__`, injected by the desktop app into pages served by the
 * configured daemon origin (main window, HUD and voice pill). Implementation: src-tauri/src/bridge.js.
 * apps/jarvis-app can copy this file (type-only) to detect and use the desktop shell.
 *
 * Usage in the web app:
 *   const desktop = window.__JARVIS_DESKTOP__;
 *   if (desktop) { document.documentElement.dataset.shell = "desktop"; ... }
 */
export type DesktopEventName = "command" | "approvals" | "listening" | "hud-shown" | "voice-state" | "talk" | "voice-command";

/**
 * Voice mode as the desktop pill window shows it. "listening" and "speaking" look the same
 * there: the pill window measures the microphone itself, so no audio levels cross the bridge.
 * Added later (older desktop apps refuse them): "transcribing" (released, waiting for text),
 * "done" (a brief wipe before off) and "failed" (coral, briefly).
 */
export type VoiceState = "off" | "listening" | "speaking" | "thinking" | "replying" | "transcribing" | "done" | "failed";

export interface DesktopEventDetail {
  command: null;
  approvals: null;
  listening: { paused: boolean };
  "hud-shown": null;
  /** Voice mode changed (sent to every window, the requester included; "off" after a click on the pill). */
  "voice-state": { state: VoiceState };
  /**
   * Pill window only: the global talk key was pressed ("start": record now; the pill already
   * shows "listening") or released ("stop": transcribe, then `submitVoiceCommand`).
   */
  talk: { action: TalkAction };
  /** Main window only: text spoken through the talk key; run it like a spoken request. */
  "voice-command": { text: string };
}

export type TalkAction = "start" | "stop";

/** The global talk key: hold to talk (default) or press to start and press again to send. */
export type TalkMode = "hold" | "toggle";

export interface TalkHotkey {
  enabled: boolean;
  /** Accelerator text, e.g. "Alt+Shift+Space" (Option+Shift+Space on macOS), "F13". */
  shortcut: string;
  mode: TalkMode;
}

export interface DesktopState {
  listeningPaused: boolean;
  pendingApprovals: number;
  /** Added with setVoiceState; absent in older desktop apps. */
  voiceState?: VoiceState;
  /** Added with the talk key; absent in older desktop apps. */
  talkHotkey?: TalkHotkey;
}

export interface JarvisDesktopBridge {
  readonly version: 1;
  readonly platform: "macos" | "windows" | "linux" | string;
  /** Which desktop window this page is in. */
  readonly window: "main" | "hud" | "voice" | "orb";
  readonly appVersion: string;
  /** Native notification; skipped while a Jarvis window has focus. Call it for approval.requested and finished tasks. */
  notify(n: { title: string; body?: string }): Promise<void>;
  /** Updates the tray item and the Dock badge. Call whenever the pending approval count changes. */
  setPendingApprovals(count: number): Promise<void>;
  hideHud(): Promise<void>;
  /** Shows the corner orb (bottom right, over every app) after the page opened another app. Optional (newer apps). */
  showOrb?(): Promise<void>;
  /** Hides the corner orb; `back` brings the main window forward too. Optional (newer apps). */
  hideOrb?(back?: boolean): Promise<void>;
  /** Shows the main window, optionally at a same-origin path such as "/tasks/abc". */
  showMain(path?: string): Promise<void>;
  /** Main window only: back to the bundled setup page (e.g. from the pair screen). Newer apps; feature-detect. */
  showOnboarding?(): Promise<void>;
  getState(): Promise<DesktopState>;
  /**
   * Shows the voice pill window (top centre, under the menu bar) for any state but "off", and
   * hides it for "off". Optional: older desktop apps lack it, so feature-detect before calling.
   * An "off" from a window that didn't start voice mode is ignored, except from the pill itself.
   */
  setVoiceState?(state: VoiceState): Promise<void>;
  /**
   * Pill window only: hands the text of a talk-key turn to the main window (`voice-command`).
   * Rejects when the main window can't take it (not paired, daemon down). Optional (newer apps).
   */
  submitVoiceCommand?(text: string): Promise<void>;
  /**
   * Changes the talk key; omitted fields stay. Resolves to the saved setting; rejects with a
   * readable message for an invalid binding or one another app holds. Optional (newer apps).
   */
  setTalkHotkey?(change: Partial<TalkHotkey>): Promise<TalkHotkey>;
  /** Also dispatched as DOM events named `jarvis-desktop:<name>` on window. Returns an unsubscribe function. */
  on<K extends DesktopEventName>(name: K, callback: (detail: DesktopEventDetail[K]) => void): () => void;
}

declare global {
  interface Window {
    __JARVIS_DESKTOP__?: JarvisDesktopBridge;
  }
}
