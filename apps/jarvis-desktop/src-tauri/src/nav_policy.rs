//! Which URLs the app's webviews may load. Everything else opens in the default browser
//! (http/https) or is blocked, so a link in task output can never take over the window.

use url::Url;

use crate::config::DaemonOrigin;

/// Hosts Tauri uses for bundled assets (`tauri://localhost` on macOS/Linux,
/// `http(s)://tauri.localhost` on Windows).
const BUNDLED_HOSTS: &[&str] = &["localhost", "tauri.localhost"];

#[derive(Debug, PartialEq, Eq)]
pub enum Navigation {
    Allow,
    OpenExternally,
    Block,
}

pub fn decide(url: &Url, daemon: &DaemonOrigin) -> Navigation {
    if is_bundled(url) || daemon.same_origin(url) {
        return Navigation::Allow;
    }
    match url.scheme() {
        "http" | "https" | "mailto" => Navigation::OpenExternally,
        _ => Navigation::Block,
    }
}

fn is_bundled(url: &Url) -> bool {
    let host_ok = url.host_str().is_some_and(|h| BUNDLED_HOSTS.contains(&h));
    match url.scheme() {
        "tauri" => host_ok,
        "http" | "https" => url.host_str() == Some("tauri.localhost"),
        _ => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::default_origin;

    fn decide_str(s: &str) -> Navigation {
        decide(
            &Url::parse(s).unwrap_or_else(|e| panic!("{s}: {e}")),
            &default_origin(),
        )
    }

    #[test]
    fn allows_bundled_and_daemon() {
        assert_eq!(
            decide_str("tauri://localhost/index.html"),
            Navigation::Allow
        );
        assert_eq!(
            decide_str("http://tauri.localhost/index.html"),
            Navigation::Allow
        );
        assert_eq!(decide_str("http://127.0.0.1:7777/hud"), Navigation::Allow);
        assert_eq!(decide_str("http://127.0.0.1:7777/voice"), Navigation::Allow);
    }

    #[test]
    fn sends_other_web_links_out_and_blocks_the_rest() {
        assert_eq!(
            decide_str("http://127.0.0.1:8080/"),
            Navigation::OpenExternally
        );
        assert_eq!(
            decide_str("https://github.com/yigitoo/claude-jarvis"),
            Navigation::OpenExternally
        );
        assert_eq!(decide_str("http://localhost/"), Navigation::OpenExternally);
        assert_eq!(decide_str("file:///etc/passwd"), Navigation::Block);
        assert_eq!(decide_str("javascript:alert(1)"), Navigation::Block);
    }
}
