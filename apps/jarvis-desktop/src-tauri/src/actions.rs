//! User-level actions shared by the app menu, the tray menu, the global shortcut and deep links.
//! Menu items use `Action::id()` as their menu id, so one handler serves every menu.

use tauri::{AppHandle, Manager, Runtime};
use tauri_plugin_autostart::ManagerExt as _;
use tauri_plugin_opener::OpenerExt;

use crate::{
    bridge::{self, BridgeEvent},
    shortcuts::TALK_PRESETS,
    state::AppState,
    talk::{self, TalkMode},
    tray,
    windows::{hud, main_window, BRIDGE_WINDOWS},
};

/// Public setup guide (README section on installing and starting the daemon).
pub const SETUP_GUIDE_URL: &str = "https://github.com/yigitoo/claude-jarvis#jarvis-quick-start";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Action {
    ShowMain,
    NewCommand,
    ToggleHud,
    ShowApprovals,
    ToggleListening,
    ToggleLaunchAtLogin,
    Reload,
    OpenSetupGuide,
    Quit,
    /// Tray "Talk to Jarvis": start a talk turn, or send the one in progress.
    Talk,
    ToggleTalkHotkey,
    SetTalkMode(TalkMode),
    /// Index into shortcuts::TALK_PRESETS.
    SetTalkShortcut(usize),
}

impl Action {
    const ALL: [Action; 16] = [
        Action::ShowMain,
        Action::NewCommand,
        Action::ToggleHud,
        Action::ShowApprovals,
        Action::ToggleListening,
        Action::ToggleLaunchAtLogin,
        Action::Reload,
        Action::OpenSetupGuide,
        Action::Quit,
        Action::Talk,
        Action::ToggleTalkHotkey,
        Action::SetTalkMode(TalkMode::Hold),
        Action::SetTalkMode(TalkMode::Toggle),
        Action::SetTalkShortcut(0),
        Action::SetTalkShortcut(1),
        Action::SetTalkShortcut(2),
    ];

    pub fn id(self) -> &'static str {
        match self {
            Action::ShowMain => "show-main",
            Action::NewCommand => "new-command",
            Action::ToggleHud => "toggle-hud",
            Action::ShowApprovals => "show-approvals",
            Action::ToggleListening => "toggle-listening",
            Action::ToggleLaunchAtLogin => "toggle-launch-at-login",
            Action::Reload => "reload",
            Action::OpenSetupGuide => "open-setup-guide",
            Action::Quit => "quit",
            Action::Talk => "talk",
            Action::ToggleTalkHotkey => "toggle-talk-hotkey",
            Action::SetTalkMode(TalkMode::Hold) => "talk-mode-hold",
            Action::SetTalkMode(TalkMode::Toggle) => "talk-mode-toggle",
            Action::SetTalkShortcut(i) => TALK_PRESETS.get(i).map_or("talk-shortcut", |p| p.0),
        }
    }

    pub fn from_id(id: &str) -> Option<Self> {
        Self::ALL.into_iter().find(|a| a.id() == id)
    }
}

pub fn perform<R: Runtime>(app: &AppHandle<R>, action: Action) {
    match action {
        Action::ShowMain => main_window::show(app),
        Action::NewCommand => show_main_and_emit(app, BridgeEvent::Command),
        Action::ShowApprovals => show_main_and_emit(app, BridgeEvent::Approvals),
        Action::ToggleHud => hud::toggle(app),
        Action::ToggleListening => toggle_listening(app),
        Action::ToggleLaunchAtLogin => toggle_launch_at_login(app),
        Action::Reload => main_window::reload(app),
        Action::OpenSetupGuide => open_setup_guide(app),
        Action::Quit => app.exit(0),
        Action::Talk => talk::toggle(app),
        Action::ToggleTalkHotkey => change_talk_hotkey(app, |c| c.enabled = !c.enabled),
        Action::SetTalkMode(mode) => change_talk_hotkey(app, |c| c.mode = mode),
        Action::SetTalkShortcut(i) => {
            if let Some((_, binding)) = TALK_PRESETS.get(i) {
                change_talk_hotkey(app, |c| {
                    c.shortcut = (*binding).to_owned();
                    c.enabled = true;
                });
            }
        }
    }
}

/// Menu changes to the talk key; a refused one (key taken) leaves the menu as it was.
fn change_talk_hotkey<R: Runtime>(
    app: &AppHandle<R>,
    change: impl FnOnce(&mut crate::config::TalkHotkeyConfig),
) {
    if let Err(err) = talk::update_settings(app, change) {
        log::warn!("{err}");
        tray::set_talk_hotkey(app, &app.state::<AppState>().config().talk_hotkey);
    }
}

fn show_main_and_emit<R: Runtime>(app: &AppHandle<R>, event: BridgeEvent) {
    hud::hide(app);
    main_window::show(app);
    bridge::dispatch(app, &[main_window::LABEL], event);
}

fn toggle_listening<R: Runtime>(app: &AppHandle<R>) {
    let paused = app.state::<AppState>().toggle_listening_paused();
    tray::set_listening_paused(app, paused);
    bridge::dispatch(app, BRIDGE_WINDOWS, BridgeEvent::Listening { paused });
}

fn toggle_launch_at_login<R: Runtime>(app: &AppHandle<R>) {
    let launcher = app.autolaunch();
    let enabled = launcher.is_enabled().unwrap_or(false);
    let result = if enabled {
        launcher.disable()
    } else {
        launcher.enable()
    };
    if let Err(err) = result {
        log::warn!("could not change launch at login: {err}");
    }
    tray::set_launch_at_login(app, launcher.is_enabled().unwrap_or(false));
}

pub fn open_setup_guide<R: Runtime>(app: &AppHandle<R>) {
    if let Err(err) = app.opener().open_url(SETUP_GUIDE_URL, None::<&str>) {
        log::warn!("could not open setup guide: {err}");
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ids_round_trip_and_are_unique() {
        for action in Action::ALL {
            assert_eq!(Action::from_id(action.id()), Some(action));
        }
        let mut ids: Vec<_> = Action::ALL.iter().map(|a| a.id()).collect();
        ids.sort_unstable();
        ids.dedup();
        assert_eq!(ids.len(), Action::ALL.len());
        assert_eq!(Action::from_id("nope"), None);
    }

    #[test]
    fn every_talk_preset_has_a_menu_action() {
        for (index, (id, _)) in TALK_PRESETS.iter().enumerate() {
            assert_eq!(Action::from_id(id), Some(Action::SetTalkShortcut(index)));
        }
    }
}
