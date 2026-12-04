//! One-click pairing when the daemon runs on this computer.
//!
//! `jarvis pair` mints a one-time code through the daemon's loopback-only admin API, using the
//! admin secret the daemon writes (0600) into its config dir. The desktop app runs as the same
//! user, so it may do exactly what the CLI does and skip the trip to Terminal. The code still
//! goes through the normal web-app pairing (POST /v1/pair), so this app never sees a device
//! token. Remote daemons (tailscale serve) keep the manual code flow.

use std::{
    env, fs,
    path::{Path, PathBuf},
    time::Duration,
};

use serde::Deserialize;
use ureq::Agent;

use crate::config::DaemonOrigin;

/// apps/jarvis-daemon/src/admin/contract.ts
const ADMIN_HEADER: &str = "x-jarvis-admin";
const PAIR_CODE_PATH: &str = "/_admin/pair-code";
/// apps/jarvis-daemon/src/config/paths.ts
const ADMIN_SECRET_FILE: &str = "admin.secret";
const DOT_DIR: &str = ".jarvis";
const XDG_DIR: &str = "jarvis";
const REQUEST_TIMEOUT: Duration = Duration::from_secs(5);

#[derive(Deserialize)]
struct PairCodeResponse {
    code: String,
}

/// Same order as the daemon's `resolveJarvisHome`: $JARVIS_HOME, ~/.jarvis if present,
/// $XDG_CONFIG_HOME/jarvis, then ~/.jarvis.
fn jarvis_home(
    jarvis_home_env: Option<String>,
    xdg_env: Option<String>,
    home: Option<PathBuf>,
) -> Option<PathBuf> {
    if let Some(dir) = jarvis_home_env.filter(|v| !v.is_empty()) {
        return Some(PathBuf::from(dir));
    }
    let dot = home.map(|h| h.join(DOT_DIR));
    if let Some(dot) = dot.as_ref().filter(|d| d.exists()) {
        return Some(dot.clone());
    }
    if let Some(xdg) = xdg_env.filter(|v| !v.is_empty()) {
        return Some(Path::new(&xdg).join(XDG_DIR));
    }
    dot
}

fn read_secret(dir: &Path) -> Result<String, String> {
    let secret = fs::read_to_string(dir.join(ADMIN_SECRET_FILE)).map_err(|_| {
        "Jarvis on this computer has not written its admin key yet. Restart it with `jarvis start`, or use a code from `jarvis pair`.".to_owned()
    })?;
    let secret = secret.trim().to_owned();
    if secret.is_empty() {
        return Err(
            "The Jarvis admin key file is empty. Restart Jarvis with `jarvis start`.".into(),
        );
    }
    Ok(secret)
}

/// Asks the local daemon for a one-time pairing code.
pub fn request_code(origin: &DaemonOrigin) -> Result<String, String> {
    if !origin.is_loopback() {
        return Err("One-click pairing only works when Jarvis runs on this computer. Run `jarvis pair` there and type the code.".into());
    }
    let dir = jarvis_home(
        env::var("JARVIS_HOME").ok(),
        env::var("XDG_CONFIG_HOME").ok(),
        env::var_os("HOME").map(PathBuf::from),
    )
    .ok_or_else(|| "Cannot find the Jarvis config folder (no HOME).".to_owned())?;
    let secret = read_secret(&dir)?;

    let agent: Agent = Agent::config_builder()
        .timeout_global(Some(REQUEST_TIMEOUT))
        .build()
        .into();
    let mut response = agent
        .post(origin.join(PAIR_CODE_PATH).as_str())
        .header(ADMIN_HEADER, &secret)
        .send_empty()
        .map_err(|err| match err {
            ureq::Error::StatusCode(401 | 403) => {
                "Jarvis refused the admin key; it may have restarted with a new one. Try again."
                    .to_owned()
            }
            other => format!("Could not get a pairing code: {other}"),
        })?;
    let text = response
        .body_mut()
        .read_to_string()
        .map_err(|err| format!("Unreadable pairing answer: {err}"))?;
    let body: PairCodeResponse =
        serde_json::from_str(&text).map_err(|err| format!("Unexpected pairing answer: {err}"))?;
    Ok(body.code)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn env_override_wins() {
        let dir = jarvis_home(
            Some("/tmp/j".into()),
            Some("/x".into()),
            Some("/home/u".into()),
        );
        assert_eq!(dir, Some(PathBuf::from("/tmp/j")));
    }

    #[test]
    fn xdg_used_only_when_dot_dir_is_missing() {
        let home = PathBuf::from("/definitely/not/a/home");
        assert_eq!(
            jarvis_home(None, Some("/cfg".into()), Some(home.clone())),
            Some(PathBuf::from("/cfg/jarvis"))
        );
        assert_eq!(
            jarvis_home(None, None, Some(home.clone())),
            Some(home.join(".jarvis"))
        );
    }

    #[test]
    fn rejects_remote_origins() {
        let origin = DaemonOrigin::parse("https://mac.tail1234.ts.net").unwrap();
        assert!(request_code(&origin).unwrap_err().contains("this computer"));
    }
}
