//! Desktop settings (`desktop.json` in the app config dir) and daemon address validation.

use std::{fmt, fs, io, path::PathBuf};

use serde::{Deserialize, Serialize};
use url::Url;

use crate::talk::TalkMode;

/// Where `jarvis start` listens by default (apps/jarvis-daemon/src/config.ts DEFAULT_PORT).
pub const DEFAULT_DAEMON_URL: &str = "http://127.0.0.1:7777";
/// Overrides the saved daemon address for this launch only.
pub const DAEMON_URL_ENV: &str = "JARVIS_DAEMON_URL";
const CONFIG_FILE: &str = "desktop.json";
const LOOPBACK_HOSTS: &[&str] = &["127.0.0.1", "localhost", "[::1]"];

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", default)]
pub struct DesktopConfig {
    pub daemon_url: String,
    /// Set once the user finished (or skipped) first-run onboarding.
    pub onboarded: bool,
    /// The global talk key (absent in files written before it existed: defaults apply).
    pub talk_hotkey: TalkHotkeyConfig,
}

impl Default for DesktopConfig {
    fn default() -> Self {
        Self {
            daemon_url: DEFAULT_DAEMON_URL.to_owned(),
            onboarded: false,
            talk_hotkey: TalkHotkeyConfig::default(),
        }
    }
}

/// Option+Shift+Space on macOS, Alt+Shift+Space elsewhere. Not Option+Space (the HUD) and not
/// Ctrl+Option+Space (macOS "next input source").
pub const DEFAULT_TALK_SHORTCUT: &str = "Alt+Shift+Space";

/// `talkHotkey` in desktop.json.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", default)]
pub struct TalkHotkeyConfig {
    pub enabled: bool,
    /// Accelerator syntax of tauri-plugin-global-shortcut, e.g. "Alt+Shift+Space", "F13".
    pub shortcut: String,
    pub mode: TalkMode,
}

impl Default for TalkHotkeyConfig {
    fn default() -> Self {
        Self {
            enabled: true,
            shortcut: DEFAULT_TALK_SHORTCUT.to_owned(),
            mode: TalkMode::Hold,
        }
    }
}

#[derive(Debug)]
pub enum ConfigError {
    InvalidUrl(String),
    UnsupportedScheme(String),
    /// Plain http is only accepted for loopback; anything remote must be https (tailscale serve).
    InsecureRemote,
    HasPath,
    OverriddenByEnv,
    Io(io::Error),
    Json(serde_json::Error),
}

impl fmt::Display for ConfigError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::InvalidUrl(detail) => write!(f, "That is not a valid address ({detail})."),
            Self::UnsupportedScheme(s) => write!(f, "Use an http:// or https:// address, not {s}://."),
            Self::InsecureRemote => write!(f, "Remote addresses must use https:// (for example from tailscale serve). Plain http:// is only allowed for 127.0.0.1."),
            Self::HasPath => write!(f, "Enter only the address, without a path (for example {DEFAULT_DAEMON_URL})."),
            Self::OverriddenByEnv => write!(f, "{DAEMON_URL_ENV} is set, so the saved address would be ignored. Unset it first."),
            Self::Io(err) => write!(f, "Could not save settings: {err}"),
            Self::Json(err) => write!(f, "Settings file is not valid JSON: {err}"),
        }
    }
}

impl std::error::Error for ConfigError {}

/// A validated daemon origin: http(s), host and optional port, nothing else.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DaemonOrigin(Url);

impl DaemonOrigin {
    pub fn parse(input: &str) -> Result<Self, ConfigError> {
        let url = Url::parse(input.trim()).map_err(|e| ConfigError::InvalidUrl(e.to_string()))?;
        match url.scheme() {
            "https" => {}
            "http" if is_loopback(&url) => {}
            "http" => return Err(ConfigError::InsecureRemote),
            other => return Err(ConfigError::UnsupportedScheme(other.to_owned())),
        }
        if url.host_str().is_none() {
            return Err(ConfigError::InvalidUrl("missing host".into()));
        }
        let path_is_root = url.path() == "/" || url.path().is_empty();
        if !path_is_root || url.query().is_some() || url.fragment().is_some() {
            return Err(ConfigError::HasPath);
        }
        Ok(Self(url))
    }

    /// e.g. `http://127.0.0.1:7777`
    pub fn as_str(&self) -> String {
        self.0.origin().ascii_serialization()
    }

    /// Absolute URL for a daemon-relative path such as `/v1/health` or `/hud`.
    pub fn join(&self, path: &str) -> Url {
        let mut url = self.0.clone();
        url.set_path(path);
        url
    }

    /// Glob used for the runtime IPC capability (`remote.urls`).
    pub fn ipc_pattern(&self) -> String {
        format!("{}/*", self.as_str())
    }

    pub fn same_origin(&self, other: &Url) -> bool {
        self.0.origin() == other.origin()
    }

    /// True for http://127.0.0.1, localhost and [::1]: the daemon runs on this computer.
    pub fn is_loopback(&self) -> bool {
        is_loopback(&self.0)
    }
}

fn is_loopback(url: &Url) -> bool {
    url.host_str().is_some_and(|h| LOOPBACK_HOSTS.contains(&h))
}

/// Reads and writes `desktop.json`. A missing or unreadable file means defaults.
pub struct ConfigStore {
    path: PathBuf,
}

impl ConfigStore {
    pub fn new(config_dir: PathBuf) -> Self {
        Self {
            path: config_dir.join(CONFIG_FILE),
        }
    }

    pub fn load(&self) -> DesktopConfig {
        match fs::read_to_string(&self.path) {
            Ok(raw) => serde_json::from_str(&raw).unwrap_or_else(|err| {
                log::warn!("ignoring invalid {}: {err}", self.path.display());
                DesktopConfig::default()
            }),
            Err(err) if err.kind() == io::ErrorKind::NotFound => DesktopConfig::default(),
            Err(err) => {
                log::warn!("cannot read {}: {err}", self.path.display());
                DesktopConfig::default()
            }
        }
    }

    pub fn save(&self, config: &DesktopConfig) -> Result<(), ConfigError> {
        if let Some(dir) = self.path.parent() {
            fs::create_dir_all(dir).map_err(ConfigError::Io)?;
        }
        let json = serde_json::to_string_pretty(config).map_err(ConfigError::Json)?;
        fs::write(&self.path, json).map_err(ConfigError::Io)
    }
}

/// The daemon origin for this launch: env override, then saved setting, then the default.
pub fn resolve_origin(config: &DesktopConfig, env_value: Option<String>) -> DaemonOrigin {
    let candidates = [env_value, Some(config.daemon_url.clone())];
    for candidate in candidates.into_iter().flatten() {
        match DaemonOrigin::parse(&candidate) {
            Ok(origin) => return origin,
            Err(err) => log::warn!("ignoring daemon address {candidate:?}: {err}"),
        }
    }
    default_origin()
}

pub fn default_origin() -> DaemonOrigin {
    // The constant is a known-good address; parse failure here is a programming error.
    DaemonOrigin::parse(DEFAULT_DAEMON_URL)
        .unwrap_or_else(|err| panic!("DEFAULT_DAEMON_URL invalid: {err}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_loopback_http_and_remote_https() {
        assert!(DaemonOrigin::parse("http://127.0.0.1:7777").is_ok());
        assert!(DaemonOrigin::parse("http://localhost:7777/").is_ok());
        assert!(DaemonOrigin::parse("https://mac.tail1234.ts.net").is_ok());
    }

    #[test]
    fn rejects_insecure_remote_paths_and_other_schemes() {
        assert!(matches!(
            DaemonOrigin::parse("http://192.168.1.5:7777"),
            Err(ConfigError::InsecureRemote)
        ));
        assert!(matches!(
            DaemonOrigin::parse("http://127.0.0.1:7777/app"),
            Err(ConfigError::HasPath)
        ));
        assert!(matches!(
            DaemonOrigin::parse("file:///etc/passwd"),
            Err(ConfigError::UnsupportedScheme(_))
        ));
        assert!(DaemonOrigin::parse("not a url").is_err());
    }

    #[test]
    fn env_override_wins_and_bad_values_fall_back() {
        let cfg = DesktopConfig::default();
        let env = Some("https://box.example.ts.net".to_owned());
        assert_eq!(
            resolve_origin(&cfg, env).as_str(),
            "https://box.example.ts.net"
        );
        let bad = Some("ftp://nope".to_owned());
        assert_eq!(resolve_origin(&cfg, bad).as_str(), DEFAULT_DAEMON_URL);
    }

    #[test]
    fn files_without_the_talk_key_get_its_defaults() {
        let old: DesktopConfig =
            serde_json::from_str(r#"{"daemonUrl":"http://127.0.0.1:7777","onboarded":true}"#)
                .unwrap_or_default();
        assert!(old.onboarded);
        assert_eq!(old.talk_hotkey, TalkHotkeyConfig::default());
        assert!(old.talk_hotkey.enabled);
        assert_eq!(old.talk_hotkey.shortcut, DEFAULT_TALK_SHORTCUT);

        let custom: DesktopConfig = serde_json::from_str(
            r#"{"talkHotkey":{"enabled":false,"shortcut":"F13","mode":"toggle"}}"#,
        )
        .unwrap_or_default();
        assert_eq!(
            custom.talk_hotkey,
            TalkHotkeyConfig {
                enabled: false,
                shortcut: "F13".into(),
                mode: TalkMode::Toggle
            }
        );
    }

    #[test]
    fn joins_paths_and_builds_ipc_pattern() {
        let origin = default_origin();
        assert_eq!(origin.join("/hud").as_str(), "http://127.0.0.1:7777/hud");
        assert_eq!(origin.ipc_pattern(), "http://127.0.0.1:7777/*");
    }
}
