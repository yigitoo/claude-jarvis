import type { MediaCommand } from "@superskill/protocol";

export type Platform = NodeJS.Platform;

/** A program + argv, always run with execFile (never through a shell string). */
export interface CommandSpec {
  file: string;
  args: string[];
}

export class UnsupportedPlatformError extends Error {
  override name = "UnsupportedPlatformError";
}

/** Characters cmd.exe would interpret inside `start` arguments. */
const WINDOWS_CMD_META = /[&|<>^"%\r\n]/;

export function openAppCommand(target: string, platform: Platform): CommandSpec {
  if (platform === "darwin") return { file: "open", args: ["-a", target] };
  if (platform === "linux") return { file: "gtk-launch", args: [target] };
  if (platform === "win32") {
    if (WINDOWS_CMD_META.test(target)) throw new UnsupportedPlatformError("App names with shell metacharacters are not allowed on Windows");
    return { file: "cmd.exe", args: ["/d", "/c", "start", "", target] };
  }
  throw new UnsupportedPlatformError(`open-app is not supported on ${platform}`);
}

/** Opens a URL or a local path with the OS default handler. */
export function openTargetCommand(target: string, platform: Platform, isUrl: boolean): CommandSpec {
  if (platform === "darwin") return { file: "open", args: [target] };
  if (platform === "linux") return { file: "xdg-open", args: [target] };
  if (platform === "win32") return isUrl ? { file: "rundll32.exe", args: ["url.dll,FileProtocolHandler", target] } : { file: "explorer.exe", args: [target] };
  throw new UnsupportedPlatformError(`opening files/URLs is not supported on ${platform}`);
}

/** Fixed AppleScript snippets (no interpolation). Prefers Spotify when it is running, else Music. */
const MAC_PLAYER = (verb: string): string =>
  `if application "Spotify" is running then\ntell application "Spotify" to ${verb}\nelse\ntell application "Music" to ${verb}\nend if`;
const MAC_VOLUME_STEP = 6;
const MAC_MEDIA: Record<MediaCommand, string> = {
  "play-pause": MAC_PLAYER("playpause"),
  next: MAC_PLAYER("next track"),
  previous: MAC_PLAYER("previous track"),
  "volume-up": `set volume output volume ((output volume of (get volume settings)) + ${MAC_VOLUME_STEP})`,
  "volume-down": `set volume output volume ((output volume of (get volume settings)) - ${MAC_VOLUME_STEP})`,
  mute: "set volume output muted (not (output muted of (get volume settings)))",
};

const LINUX_VOLUME_STEP = "5%";
const LINUX_MEDIA: Record<MediaCommand, CommandSpec> = {
  "play-pause": { file: "playerctl", args: ["play-pause"] },
  next: { file: "playerctl", args: ["next"] },
  previous: { file: "playerctl", args: ["previous"] },
  "volume-up": { file: "pactl", args: ["set-sink-volume", "@DEFAULT_SINK@", `+${LINUX_VOLUME_STEP}`] },
  "volume-down": { file: "pactl", args: ["set-sink-volume", "@DEFAULT_SINK@", `-${LINUX_VOLUME_STEP}`] },
  mute: { file: "pactl", args: ["set-sink-mute", "@DEFAULT_SINK@", "toggle"] },
};

export function mediaCommand(cmd: MediaCommand, platform: Platform): CommandSpec {
  if (platform === "darwin") return { file: "osascript", args: ["-e", MAC_MEDIA[cmd]] };
  if (platform === "linux") return LINUX_MEDIA[cmd];
  throw new UnsupportedPlatformError(`Media keys are not supported on ${platform} yet (macOS uses osascript, Linux uses playerctl/pactl).`);
}
