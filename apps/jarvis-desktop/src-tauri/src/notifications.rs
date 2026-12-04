//! Native notifications requested by the web app (approval requests, finished tasks).
//!
//! Design choice: the web app already holds the authenticated SSE stream (GET /v1/events), so
//! it decides what is notification-worthy and calls `bridge.notify()`. The desktop shell never
//! holds the device token and opens no second event stream.

use serde::Deserialize;
use tauri::{AppHandle, Runtime};
use tauri_plugin_notification::NotificationExt;

use crate::windows::app_has_focus;

const MAX_TITLE_CHARS: usize = 120;
const MAX_BODY_CHARS: usize = 400;

#[derive(Debug, Deserialize)]
pub struct NotificationRequest {
    pub title: String,
    pub body: Option<String>,
}

fn clip(text: &str, max: usize) -> String {
    let mut clipped: String = text.chars().take(max).collect();
    if text.chars().count() > max {
        clipped.push('…');
    }
    clipped
}

/// Shows a notification unless the user is already looking at Jarvis.
pub fn notify<R: Runtime>(app: &AppHandle<R>, request: &NotificationRequest) -> Result<(), String> {
    if app_has_focus(app) {
        return Ok(());
    }
    let mut builder = app
        .notification()
        .builder()
        .title(clip(&request.title, MAX_TITLE_CHARS));
    if let Some(body) = request.body.as_deref().filter(|b| !b.is_empty()) {
        builder = builder.body(clip(body, MAX_BODY_CHARS));
    }
    builder.show().map_err(|err| err.to_string())
}

#[cfg(test)]
mod tests {
    use super::clip;

    #[test]
    fn clips_long_text_on_char_boundaries() {
        assert_eq!(clip("short", 10), "short");
        assert_eq!(clip("çok uzun metin", 3), "çok…");
    }
}
