/** Typed wrappers around the Rust commands in src-tauri/src/commands/onboarding.rs. */
import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";

/** Mirrors `DaemonStatus` in src-tauri/src/daemon.rs. */
export interface DaemonStatus {
  url: string;
  reachable: boolean;
  computerName: string | null;
  version: string | null;
  detail: string | null;
}

/** Mirrors `OnboardingInfo` in src-tauri/src/commands/onboarding.rs. */
export interface OnboardingInfo {
  daemonUrl: string;
  defaultDaemonUrl: string;
  daemonUrlLocked: boolean;
  /** The daemon is on this computer, so one-click pairing is possible. */
  localDaemon: boolean;
  onboarded: boolean;
  platform: string;
  status: DaemonStatus | null;
}

/** Emitted by src-tauri/src/watcher.rs (DAEMON_STATUS_EVENT). */
const DAEMON_STATUS_EVENT = "daemon-status";

export const ipc = {
  info: () => invoke<OnboardingInfo>("onboarding_info"),
  checkDaemon: () => invoke<DaemonStatus>("check_daemon"),
  openDaemon: () => invoke<void>("open_daemon"),
  pair: (code: string) => invoke<void>("pair_with_code", { code }),
  pairThisComputer: () => invoke<void>("pair_this_computer"),
  setDaemonUrl: (url: string) => invoke<void>("set_daemon_url", { url }),
  openSetupGuide: () => invoke<void>("open_setup_guide"),
  onStatus: (handler: (status: DaemonStatus) => void): Promise<UnlistenFn> =>
    listen<DaemonStatus>(DAEMON_STATUS_EVENT, (event) => handler(event.payload)),
};

/** Commands reject with a human-readable string; anything else is unexpected. */
export function errorMessage(err: unknown): string {
  if (typeof err === "string") return err;
  if (err instanceof Error) return err.message;
  return "Something went wrong. Try again.";
}
