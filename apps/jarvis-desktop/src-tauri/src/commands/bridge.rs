//! Commands for the daemon-served web app, called through `window.__JARVIS_DESKTOP__`.

use serde::Serialize;
use tauri::{AppHandle, Runtime, State, WebviewWindow};

use super::CommandResult;
use crate::{
    bridge::{self, BridgeEvent},
    config::TalkHotkeyConfig,
    notifications::{self, NotificationRequest},
    state::{AppState, MainView},
    talk::{self, TalkKey, TalkMode},
    tray,
    voice::VoiceState,
    windows::{hud, main_window, orb, voice_pill, BRIDGE_WINDOWS},
};

/// Longer spoken text than this is not a command anyone said into a push-to-talk key.
const MAX_VOICE_COMMAND_CHARS: usize = 4000;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DesktopState {
    listening_paused: bool,
    pending_approvals: u32,
    voice_state: VoiceState,
    talk_hotkey: TalkHotkeyConfig,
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

/// "Back to setup" from the web app's pair screen: reopens the onboarding page and forgets
/// that onboarding finished, so the watcher does not bounce straight back to the web app.
#[tauri::command]
pub fn desktop_show_onboarding<R: Runtime>(
    app: AppHandle<R>,
    state: State<'_, AppState>,
) -> CommandResult<()> {
    state
        .update_config(|c| c.onboarded = false)
        .map_err(|err| err.to_string())?;
    hud::hide(&app);
    main_window::show_onboarding(&app);
    main_window::show(&app);
    Ok(())
}

#[tauri::command]
pub fn desktop_state(state: State<'_, AppState>) -> DesktopState {
    DesktopState {
        listening_paused: state.listening_paused(),
        pending_approvals: state.pending_approvals(),
        voice_state: state.voice_state(),
        talk_hotkey: state.config().talk_hotkey,
    }
}

/// Voice mode from a page (`setVoiceState`): shows or hides the pill window and tells every
/// bridge window, the sender included (the pill page then closes its mic after a click).
/// Unknown states are rejected by deserialization.
#[tauri::command]
pub fn desktop_set_voice_state<R: Runtime>(
    app: AppHandle<R>,
    webview_window: WebviewWindow<R>,
    state: State<'_, AppState>,
    voice_state: VoiceState,
) {
    let Some(next) = state.request_voice_state(webview_window.label(), voice_state) else {
        return;
    };
    // The talk turn moved on (sent, failed, clicked away, or another window took over).
    if next != VoiceState::Listening {
        state.talk_key(TalkKey::ended);
    }
    voice_pill::apply(&app, next);
    bridge::dispatch(
        &app,
        BRIDGE_WINDOWS,
        BridgeEvent::VoiceState { state: next },
    );
}

/// Pill window only: the text of a talk-key turn, handed to the main window, which runs it like
/// any spoken request (bridge event `voice-command`). Fails if the main window is not showing
/// the web app (not paired yet, or the daemon is down), so the pill can show "failed".
#[tauri::command]
pub fn desktop_submit_voice_command<R: Runtime>(
    app: AppHandle<R>,
    webview_window: WebviewWindow<R>,
    state: State<'_, AppState>,
    text: String,
) -> CommandResult<()> {
    if webview_window.label() != voice_pill::LABEL {
        return Err("only the voice pill submits voice commands".into());
    }
    state.talk_key(TalkKey::ended);
    let text = text.trim();
    if text.is_empty() {
        return Err("nothing was said".into());
    }
    if text.chars().count() > MAX_VOICE_COMMAND_CHARS {
        return Err("that was too long for one command".into());
    }
    if state.view() != MainView::Daemon {
        return Err("Open Jarvis and pair this computer first".into());
    }
    bridge::dispatch(
        &app,
        &[main_window::LABEL],
        BridgeEvent::VoiceCommand {
            text: text.to_owned(),
        },
    );
    Ok(())
}

/// Changes the talk key (`setTalkHotkey`). Omitted fields keep their value. Returns the saved
/// setting; an invalid binding, or one another app holds, is refused and nothing changes.
#[tauri::command]
pub fn desktop_set_talk_hotkey<R: Runtime>(
    app: AppHandle<R>,
    enabled: Option<bool>,
    shortcut: Option<String>,
    mode: Option<TalkMode>,
) -> CommandResult<TalkHotkeyConfig> {
    talk::update_settings(&app, |config| {
        if let Some(enabled) = enabled {
            config.enabled = enabled;
        }
        if let Some(shortcut) = shortcut {
            config.shortcut = shortcut;
        }
        if let Some(mode) = mode {
            config.mode = mode;
        }
    })
}

/// Shows the corner orb (bottom right, over every app) after the page opened another app.
#[tauri::command]
pub fn desktop_show_orb<R: Runtime>(app: AppHandle<R>) {
    hud::hide(&app);
    orb::show(&app);
}

/// Hides the corner orb; with `back`, brings the main window forward at the full-screen HUD.
#[tauri::command]
pub fn desktop_hide_orb<R: Runtime>(app: AppHandle<R>, back: Option<bool>) {
    orb::hide(&app);
    if back.unwrap_or(false) {
        main_window::show(&app);
    }
}
