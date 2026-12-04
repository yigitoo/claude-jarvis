//! Commands for the bundled onboarding page (ui/).

use serde::Serialize;
use tauri::{AppHandle, Runtime, State};

use super::{to_message, CommandResult};
use crate::{
    actions,
    config::{DaemonOrigin, DAEMON_URL_ENV, DEFAULT_DAEMON_URL},
    daemon::DaemonStatus,
    local_pair,
    pairing::{normalize_code, pair_url},
    state::AppState,
    watcher,
    windows::main_window,
};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OnboardingInfo {
    daemon_url: String,
    default_daemon_url: &'static str,
    /// The address comes from JARVIS_DAEMON_URL and cannot be changed in the UI.
    daemon_url_locked: bool,
    /// The daemon is on this computer, so one-click pairing is possible.
    local_daemon: bool,
    onboarded: bool,
    platform: &'static str,
    status: Option<DaemonStatus>,
}

#[tauri::command]
pub fn onboarding_info(state: State<'_, AppState>) -> OnboardingInfo {
    OnboardingInfo {
        daemon_url: state.origin.as_str(),
        default_daemon_url: DEFAULT_DAEMON_URL,
        daemon_url_locked: std::env::var_os(DAEMON_URL_ENV).is_some(),
        local_daemon: state.origin.is_loopback(),
        onboarded: state.config().onboarded,
        platform: std::env::consts::OS,
        status: state.status(),
    }
}

/// Probes the daemon right now (the Retry button). May navigate away if the daemon is up.
#[tauri::command]
pub async fn check_daemon<R: Runtime>(app: AppHandle<R>) -> CommandResult<DaemonStatus> {
    tauri::async_runtime::spawn_blocking(move || watcher::check_now(&app))
        .await
        .map_err(to_message)
}

fn finish_onboarding(state: &AppState) -> CommandResult<()> {
    state
        .update_config(|c| c.onboarded = true)
        .map_err(to_message)
}

/// "Open Jarvis": the computer is already paired (or will be paired in the web app).
#[tauri::command]
pub fn open_daemon<R: Runtime>(app: AppHandle<R>, state: State<'_, AppState>) -> CommandResult<()> {
    finish_onboarding(&state)?;
    main_window::show_daemon(&app);
    Ok(())
}

/// Hands the one-time code from `jarvis pair` to the web app, which completes POST /v1/pair.
#[tauri::command]
pub fn pair_with_code<R: Runtime>(
    app: AppHandle<R>,
    state: State<'_, AppState>,
    code: String,
) -> CommandResult<()> {
    let code = normalize_code(&code).map_err(to_message)?;
    finish_onboarding(&state)?;
    main_window::show_daemon_url(&app, pair_url(&state.origin, &code));
    Ok(())
}

/// "Pair this Mac": gets a one-time code from the local daemon (like `jarvis pair`) and hands
/// it to the web app, so pairing on the same computer needs no Terminal.
#[tauri::command]
pub async fn pair_this_computer<R: Runtime>(
    app: AppHandle<R>,
    state: State<'_, AppState>,
) -> CommandResult<()> {
    let origin = state.origin.clone();
    let code = tauri::async_runtime::spawn_blocking(move || local_pair::request_code(&origin))
        .await
        .map_err(to_message)??;
    let code = normalize_code(&code).map_err(to_message)?;
    finish_onboarding(&state)?;
    main_window::show_daemon_url(&app, pair_url(&state.origin, &code));
    Ok(())
}

/// Saves a new daemon address and restarts, because the IPC grant is bound to one origin.
#[tauri::command]
pub fn set_daemon_url<R: Runtime>(
    app: AppHandle<R>,
    state: State<'_, AppState>,
    url: String,
) -> CommandResult<()> {
    if std::env::var_os(DAEMON_URL_ENV).is_some() {
        return Err(to_message(crate::config::ConfigError::OverriddenByEnv));
    }
    let origin = DaemonOrigin::parse(&url).map_err(to_message)?;
    state
        .update_config(|c| c.daemon_url = origin.as_str())
        .map_err(to_message)?;
    app.request_restart();
    Ok(())
}

#[tauri::command]
pub fn open_setup_guide<R: Runtime>(app: AppHandle<R>) {
    actions::open_setup_guide(&app);
}
