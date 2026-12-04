//! System-wide keyboard shortcut for the HUD.

use tauri::{AppHandle, Runtime};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

use crate::actions::{self, Action};

/// Option+Space on macOS, Alt+Space elsewhere (Spotlight/Raycast-style launcher key).
pub const HUD_SHORTCUT: &str = "Alt+Space";

pub fn plugin<R: Runtime>() -> tauri::plugin::TauriPlugin<R> {
    tauri_plugin_global_shortcut::Builder::new()
        .with_handler(|app, _shortcut, event| {
            if event.state == ShortcutState::Pressed {
                actions::perform(app, Action::ToggleHud);
            }
        })
        .build()
}

/// Registration can fail if another app already owns the key; Jarvis keeps working without it.
pub fn register<R: Runtime>(app: &AppHandle<R>) {
    if let Err(err) = app.global_shortcut().register(HUD_SHORTCUT) {
        log::warn!("could not register {HUD_SHORTCUT} for the HUD (another app may use it): {err}");
    }
}
