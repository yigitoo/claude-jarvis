//! Commands for the daemon-served web app, called through `window.__JARVIS_DESKTOP__`.

use serde::Serialize;
use tauri::{AppHandle, Runtime, State};

use super::CommandResult;
use crate::{
    notifications::{self, NotificationRequest},
    state::AppState,
    tray,
    windows::{hud, main_window},
};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DesktopState {
    listening_paused: bool,
    pending_approvals: u32,
}

#[tauri::command]
pub fn desktop_notify<R: Runtime>(
    app: AppHandle<R>,
    title: String,
    body: Option<String>,
) -> CommandResult<()> {
    notifications::notify(&app, &NotificationRequest { title, body })
}

#[tauri::command]
pub fn desktop_set_pending_approvals<R: Runtime>(
    app: AppHandle<R>,
    state: State<'_, AppState>,
    count: u32,
) {
    state.set_pending_approvals(count);
    tray::set_pending_approvals(&app, count);
    main_window::set_badge(&app, count);
}

#[tauri::command]
pub fn desktop_hide_hud<R: Runtime>(app: AppHandle<R>) {
    hud::hide(&app);
}

/// Brings the main window forward, optionally at a daemon path such as `/tasks/abc`.
#[tauri::command]
pub fn desktop_show_main<R: Runtime>(
    app: AppHandle<R>,
    state: State<'_, AppState>,
    path: Option<String>,
) -> CommandResult<()> {
    hud::hide(&app);
    if let Some(path) = path {
        let url = state
            .origin
            .join("/")
            .join(&path)
            .map_err(|err| err.to_string())?;
        if !path.starts_with('/') || !state.origin.same_origin(&url) {
            return Err("path must be a same-origin absolute path like /tasks/123".into());
        }
        main_window::show_daemon_url(&app, url);
    }
    main_window::show(&app);
    Ok(())
}

#[tauri::command]
pub fn desktop_state(state: State<'_, AppState>) -> DesktopState {
    DesktopState {
        listening_paused: state.listening_paused(),
        pending_approvals: state.pending_approvals(),
    }
}
