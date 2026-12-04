import { dirname, join } from "node:path";

/**
 * Background-service files written by `jarvis setup`, with the real paths filled in.
 * Same settings as the hand-install copies in apps/jarvis-daemon/service/ (keep them in step).
 * Both bind 127.0.0.1 only: never `--lan`, never a public address.
 */
export const LAUNCH_AGENT_LABEL = "com.superskill.jarvis";
export const SYSTEMD_UNIT = "jarvis.service";

export interface ServiceInput {
  /** Absolute path of the `jarvis` launcher (the ~/.local/bin shim or an npm link). */
  jarvisPath: string;
  /** Absolute path of the node binary, so the service finds the same Node. */
  nodePath: string;
  home: string;
}

const SYSTEM_PATH = ["/usr/local/bin", "/usr/bin", "/bin", "/usr/sbin", "/sbin"];

function uniq(xs: string[]): string[] {
  return [...new Set(xs.filter(Boolean))];
}

/** PATH for the service: where jarvis and node live, Homebrew (macOS), then the system dirs. */
export function servicePath(i: ServiceInput, platform: NodeJS.Platform): string {
  const brew = platform === "darwin" ? ["/opt/homebrew/bin"] : [];
  return uniq([dirname(i.jarvisPath), dirname(i.nodePath), join(i.home, ".local", "bin"), ...brew, ...SYSTEM_PATH]).join(":");
}

const xml = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const launchAgentPath = (home: string): string => join(home, "Library", "LaunchAgents", `${LAUNCH_AGENT_LABEL}.plist`);
export const launchAgentLog = (home: string): string => join(home, "Library", "Logs", "jarvis.log");

export function renderLaunchAgent(i: ServiceInput): string {
  const log = xml(launchAgentLog(i.home));
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<!-- Written by \`jarvis setup\`. Runs Jarvis as you while you are logged in, on 127.0.0.1 only.
     Remove: launchctl bootout gui/$(id -u)/${LAUNCH_AGENT_LABEL} && rm this file -->
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${LAUNCH_AGENT_LABEL}</string>
  <key>ProgramArguments</key>
  <array>
    <string>${xml(i.jarvisPath)}</string>
    <string>start</string>
  </array>
  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key>
    <string>${xml(servicePath(i, "darwin"))}</string>
  </dict>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <dict>
    <key>SuccessfulExit</key>
    <false/>
  </dict>
  <key>ThrottleInterval</key>
  <integer>10</integer>
  <key>ProcessType</key>
  <string>Interactive</string>
  <key>StandardOutPath</key>
  <string>${log}</string>
  <key>StandardErrorPath</key>
  <string>${log}</string>
</dict>
</plist>
`;
}

export const systemdUnitPath = (home: string): string => join(home, ".config", "systemd", "user", SYSTEMD_UNIT);

/** systemd quoting: double quotes, escaped backslashes and quotes, `%` doubled (specifier escape). */
const unitQuote = (s: string): string => `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/%/g, "%%")}"`;

export function renderSystemdUnit(i: ServiceInput): string {
  return `# Written by \`jarvis setup\`. Runs Jarvis as you (never root), on 127.0.0.1 only.
# Logs: journalctl --user -u jarvis -f
# Remove: systemctl --user disable --now jarvis && rm this file

[Unit]
Description=Jarvis - drive Claude Code from your phone
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
Environment=${unitQuote(`PATH=${servicePath(i, "linux")}`)}
ExecStart=${unitQuote(i.jarvisPath)} start
Restart=on-failure
RestartSec=5
KillSignal=SIGTERM
TimeoutStopSec=20
UMask=0077
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=full

[Install]
WantedBy=default.target
`;
}
