//! The `window.__JARVIS_DESKTOP__` bridge: injection script and Rust -> page events.

use serde::Serialize;
use serde_json::{json, Value};
use tauri::{AppHandle, Manager, Runtime};

use crate::{config::DaemonOrigin, voice::VoiceState};

const TEMPLATE: &str = include_str!("bridge.js");

/// Events the page receives as `jarvis-desktop:<name>` DOM events (or via `bridge.on(name, cb)`).
#[derive(Debug, Clone)]
pub enum BridgeEvent {
    /// Open the command bar (menu "New Command", tray "Command...").
    Command,
    /// Show pending approvals (tray item).
    Approvals,
    /// Voice listening was paused or resumed from the tray.
    Listening { paused: bool },
    /// The HUD was just shown; focus its input.
    HudShown,
    /// Voice mode changed in another window, or the pill was clicked (`Off`).
    VoiceState { state: VoiceState },
    /// Pill window only: the talk key asks it to start or stop recording ("start" | "stop").
    Talk { action: &'static str },
    /// Main window only: text spoken through the talk key, to run like any spoken request.
    VoiceCommand { text: String },
}

impl BridgeEvent {
    fn name(&self) -> &'static str {
        match self {
            Self::Command => "command",
            Self::Approvals => "approvals",
            Self::Listening { .. } => "listening",
            Self::HudShown => "hud-shown",
            Self::VoiceState { .. } => "voice-state",
            Self::Talk { .. } => "talk",
            Self::VoiceCommand { .. } => "voice-command",
        }
    }

    fn detail(&self) -> Value {
        match self {
            Self::Listening { paused } => json!({ "paused": paused }),
            Self::VoiceState { state } => json!({ "state": state }),
            Self::Talk { action } => json!({ "action": action }),
            Self::VoiceCommand { text } => json!({ "text": text }),
            _ => Value::Null,
        }
    }
}

/// The init script for one window. Values are embedded as JSON literals, never raw strings.
pub fn init_script(window_label: &str, origin: &DaemonOrigin, app_version: &str) -> String {
    [
        ("__JARVIS_DAEMON_ORIGIN__", js_literal(&origin.as_str())),
        ("__JARVIS_WINDOW__", js_literal(window_label)),
        ("__JARVIS_PLATFORM__", js_literal(std::env::consts::OS)),
        ("__JARVIS_APP_VERSION__", js_literal(app_version)),
    ]
    .iter()
    .fold(TEMPLATE.to_owned(), |script, (placeholder, value)| {
        script.replace(placeholder, value)
    })
}

fn js_literal<T: Serialize + ?Sized>(value: &T) -> String {
    serde_json::to_string(value).unwrap_or_else(|_| "null".to_owned())
}

/// Delivers `event` to the page in each listed window, if it has the bridge.
pub fn dispatch<R: Runtime>(app: &AppHandle<R>, labels: &[&str], event: BridgeEvent) {
    let script = format!(
        "window.__JARVIS_DESKTOP__ && window.__JARVIS_DESKTOP__._emit({}, {});",
        js_literal(event.name()),
        event.detail()
    );
    for label in labels {
        let Some(window) = app.get_webview_window(label) else {
            continue;
        };
        if let Err(err) = window.eval(script.as_str()) {
            log::warn!("bridge event {} to {label} failed: {err}", event.name());
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::default_origin;

    #[test]
    fn fills_every_placeholder_with_json() {
        let script = init_script("main", &default_origin(), "0.1.0");
        assert!(!script.contains("__JARVIS_DAEMON_ORIGIN__ "));
        assert!(script.contains(r#"var DAEMON_ORIGIN = "http://127.0.0.1:7777";"#));
        assert!(script.contains(r#"var WINDOW = "main";"#));
        assert!(!script.contains("= __JARVIS_"));
    }

    #[test]
    fn talk_events_carry_json_details() {
        let talk = BridgeEvent::Talk { action: "start" };
        assert_eq!(talk.name(), "talk");
        assert_eq!(talk.detail(), json!({ "action": "start" }));
        let command = BridgeEvent::VoiceCommand {
            text: "say \"hi\" </script>".into(),
        };
        assert_eq!(command.name(), "voice-command");
        // Embedded as JSON, so quotes and tags in spoken text stay data.
        assert_eq!(
            command.detail().to_string(),
            r#"{"text":"say \"hi\" </script>"}"#
        );
    }
}
