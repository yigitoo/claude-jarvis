//! Menu bar (macOS) / system tray icon and its menu.

use tauri::{
    image::Image,
    menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem},
    tray::TrayIconBuilder,
    AppHandle, Manager, Runtime,
};
use tauri_plugin_autostart::ManagerExt as _;

use crate::actions::Action;

const TRAY_ID: &str = "jarvis-tray";
const TOOLTIP: &str = "Jarvis";
/// Monochrome template image: macOS tints it for light/dark menu bars.
const TEMPLATE_ICON: &[u8] = include_bytes!("../icons/tray-template.png");

/// Items whose label or check state changes at runtime.
struct TrayItems<R: Runtime> {
    approvals: MenuItem<R>,
    listening: CheckMenuItem<R>,
    launch_at_login: CheckMenuItem<R>,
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
    let quit = item(Action::Quit, "Quit Jarvis", Some("CmdOrCtrl+Q"))?;
    let separator = || PredefinedMenuItem::separator(app);

    let menu = Menu::with_items(
        app,
        &[
            &show,
            &command,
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

#[cfg(test)]
mod tests {
    use super::approvals_label;

    #[test]
    fn pluralizes() {
        assert_eq!(approvals_label(0), "No pending approvals");
        assert_eq!(approvals_label(1), "1 pending approval");
        assert_eq!(approvals_label(3), "3 pending approvals");
    }
}
