//! Menu bar (macOS) / system tray icon and its menu.

use tauri::{
    image::Image,
    menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu},
    tray::TrayIconBuilder,
    AppHandle, Manager, Runtime,
};
use tauri_plugin_autostart::ManagerExt as _;

use crate::{
    actions::Action,
    config::TalkHotkeyConfig,
    shortcuts::{display_shortcut, TALK_PRESETS},
    state::AppState,
    talk::TalkMode,
};

const TRAY_ID: &str = "jarvis-tray";
const TOOLTIP: &str = "Jarvis";
/// Monochrome template image: macOS tints it for light/dark menu bars.
const TEMPLATE_ICON: &[u8] = include_bytes!("../icons/tray-template.png");

/// Items whose label or check state changes at runtime.
struct TrayItems<R: Runtime> {
    approvals: MenuItem<R>,
    listening: CheckMenuItem<R>,
    launch_at_login: CheckMenuItem<R>,
    talk: MenuItem<R>,
    talk_enabled: CheckMenuItem<R>,
    talk_presets: Vec<CheckMenuItem<R>>,
    talk_hold: CheckMenuItem<R>,
    talk_toggle: CheckMenuItem<R>,
}

const MACOS: bool = cfg!(target_os = "macos");

/// "Talk to Jarvis" with the key to hold, e.g. "Talk to Jarvis (hold \u{2325}\u{21E7}Space)".
fn talk_label(config: &TalkHotkeyConfig) -> String {
    if !config.enabled {
        return "Talk to Jarvis".to_owned();
    }
    let key = display_shortcut(&config.shortcut, MACOS);
    match config.mode {
        TalkMode::Hold => format!("Talk to Jarvis (hold {key})"),
        TalkMode::Toggle => format!("Talk to Jarvis ({key})"),
    }
}

fn approvals_label(count: u32) -> String {
    match count {
        0 => "No pending approvals".to_owned(),
        1 => "1 pending approval".to_owned(),
        n => format!("{n} pending approvals"),
    }
}

pub fn create<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    let item = |action: Action, text: &str, accel: Option<&str>| {
        MenuItem::with_id(app, action.id(), text, true, accel)
    };
    let show = item(Action::ShowMain, "Show Jarvis", None)?;
    let command = item(Action::NewCommand, "Command…", None)?;
    let approvals = MenuItem::with_id(
        app,
        Action::ShowApprovals.id(),
        approvals_label(0),
        false,
        None::<&str>,
    )?;
    let listening = CheckMenuItem::with_id(
        app,
        Action::ToggleListening.id(),
        "Pause listening",
        true,
        false,
        None::<&str>,
    )?;
    let login_enabled = app.autolaunch().is_enabled().unwrap_or(false);
    let launch_at_login = CheckMenuItem::with_id(
        app,
        Action::ToggleLaunchAtLogin.id(),
        "Open at login",
        true,
        login_enabled,
        None::<&str>,
    )?;
    let talk_config = app.state::<AppState>().config().talk_hotkey;
    let talk = MenuItem::with_id(
        app,
        Action::Talk.id(),
        talk_label(&talk_config),
        true,
        None::<&str>,
    )?;
    let check = |action: Action, text: &str, checked: bool| {
        CheckMenuItem::with_id(app, action.id(), text, true, checked, None::<&str>)
    };
    let talk_enabled = check(
        Action::ToggleTalkHotkey,
        "Use the Talk Shortcut",
        talk_config.enabled,
    )?;
    let talk_presets = TALK_PRESETS
        .iter()
        .enumerate()
        .map(|(index, (_, binding))| {
            check(
                Action::SetTalkShortcut(index),
                &display_shortcut(binding, MACOS),
                talk_config.shortcut == *binding,
            )
        })
        .collect::<tauri::Result<Vec<_>>>()?;
    let talk_hold = check(
        Action::SetTalkMode(TalkMode::Hold),
        "Hold to Talk",
        talk_config.mode == TalkMode::Hold,
    )?;
    let talk_toggle = check(
        Action::SetTalkMode(TalkMode::Toggle),
        "Press to Start and Stop",
        talk_config.mode == TalkMode::Toggle,
    )?;
    let quit = item(Action::Quit, "Quit Jarvis", Some("CmdOrCtrl+Q"))?;
    let separator = || PredefinedMenuItem::separator(app);

    let mut shortcut_items: Vec<&dyn tauri::menu::IsMenuItem<R>> = vec![&talk_enabled];
    let shortcut_separator = separator()?;
    shortcut_items.push(&shortcut_separator);
    shortcut_items.extend(
        talk_presets
            .iter()
            .map(|item| item as &dyn tauri::menu::IsMenuItem<R>),
    );
    let mode_separator = separator()?;
    shortcut_items.push(&mode_separator);
    shortcut_items.push(&talk_hold);
    shortcut_items.push(&talk_toggle);
    let talk_shortcut = Submenu::with_items(app, "Talk Shortcut", true, &shortcut_items)?;

    let menu = Menu::with_items(
        app,
        &[
            &show,
            &command,
            &talk,
            &talk_shortcut,
            &separator()?,
            &approvals,
            &separator()?,
            &listening,
            &launch_at_login,
            &separator()?,
            &quit,
        ],
    )?;

    let builder = TrayIconBuilder::with_id(TRAY_ID)
        .tooltip(TOOLTIP)
        .menu(&menu);
    let builder = if cfg!(target_os = "macos") {
        builder.icon_templated(Image::from_bytes(TEMPLATE_ICON)?)
    } else {
        // Template images are black-on-transparent and vanish on dark Linux/Windows panels.
        match app.default_window_icon() {
            Some(icon) => builder.icon(icon.clone()),
            None => builder.icon(Image::from_bytes(TEMPLATE_ICON)?),
        }
    };
    builder.build(app)?;
    app.manage(TrayItems {
        approvals,
        listening,
        launch_at_login,
        talk,
        talk_enabled,
        talk_presets,
        talk_hold,
        talk_toggle,
    });
    Ok(())
}

fn with_items<R: Runtime>(
    app: &AppHandle<R>,
    update: impl FnOnce(&TrayItems<R>) -> tauri::Result<()>,
) {
    let Some(items) = app.try_state::<TrayItems<R>>() else {
        return;
    };
    if let Err(err) = update(&items) {
        log::warn!("tray update failed: {err}");
    }
}

pub fn set_pending_approvals<R: Runtime>(app: &AppHandle<R>, count: u32) {
    with_items(app, |items| {
        items.approvals.set_text(approvals_label(count))?;
        items.approvals.set_enabled(count > 0)
    });
}

pub fn set_listening_paused<R: Runtime>(app: &AppHandle<R>, paused: bool) {
    with_items(app, |items| items.listening.set_checked(paused));
}

pub fn set_launch_at_login<R: Runtime>(app: &AppHandle<R>, enabled: bool) {
    with_items(app, |items| items.launch_at_login.set_checked(enabled));
}

/// Brings the talk items in line with the saved setting (check items flip themselves on click).
pub fn set_talk_hotkey<R: Runtime>(app: &AppHandle<R>, config: &TalkHotkeyConfig) {
    with_items(app, |items| {
        items.talk.set_text(talk_label(config))?;
        items.talk_enabled.set_checked(config.enabled)?;
        for (item, (_, binding)) in items.talk_presets.iter().zip(TALK_PRESETS) {
            item.set_checked(config.shortcut == *binding)?;
        }
        items.talk_hold.set_checked(config.mode == TalkMode::Hold)?;
        items
            .talk_toggle
            .set_checked(config.mode == TalkMode::Toggle)
    });
}

#[cfg(test)]
mod tests {
    use super::{approvals_label, talk_label};
    use crate::{config::TalkHotkeyConfig, talk::TalkMode};

    #[test]
    fn names_the_talk_key() {
        let mut config = TalkHotkeyConfig::default();
        let key = if cfg!(target_os = "macos") {
            "\u{2325}\u{21E7}Space"
        } else {
            "Alt+Shift+Space"
        };
        assert_eq!(talk_label(&config), format!("Talk to Jarvis (hold {key})"));
        config.mode = TalkMode::Toggle;
        assert_eq!(talk_label(&config), format!("Talk to Jarvis ({key})"));
        config.enabled = false;
        assert_eq!(talk_label(&config), "Talk to Jarvis");
    }

    #[test]
    fn pluralizes() {
        assert_eq!(approvals_label(0), "No pending approvals");
        assert_eq!(approvals_label(1), "1 pending approval");
        assert_eq!(approvals_label(3), "3 pending approvals");
    }
}
