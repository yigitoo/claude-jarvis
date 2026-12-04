//! The HUD: a small Spotlight-style panel that loads `<daemon>/hud`, shown with the global
//! shortcut and hidden again on blur or Escape (Escape is handled by the bridge script).

use tauri::{AppHandle, Manager, Runtime, WebviewUrl, WebviewWindow, WindowEvent};

use super::{bridged_builder, chrome, main_window, reveal};
use crate::{
    bridge::{self, BridgeEvent},
    state::AppState,
};

pub const LABEL: &str = "hud";
const PATH: &str = "/hud";
const TITLE: &str = "Jarvis HUD";
const SIZE: (f64, f64) = (680.0, 420.0);

/// Shows the HUD, or hides it if it is already visible. Without a reachable daemon there is
/// nothing to show, so the main window (onboarding) comes forward instead.
pub fn toggle<R: Runtime>(app: &AppHandle<R>) {
    if !app.state::<AppState>().is_daemon_reachable() {
        main_window::show(app);
        return;
    }
    if let Some(window) = app.get_webview_window(LABEL) {
        if window.is_visible().unwrap_or(false) {
            hide(app);
            return;
        }
    }
    show(app);
}

pub fn show<R: Runtime>(app: &AppHandle<R>) {
    let window = match app.get_webview_window(LABEL) {
        Some(window) => window,
        None => match create(app) {
            Ok(window) => window,
            Err(err) => {
                log::error!("could not create HUD: {err}");
                return;
            }
        },
    };
    if let Err(err) = window.center() {
        log::warn!("could not center HUD: {err}");
    }
    reveal(&window);
    bridge::dispatch(app, &[LABEL], BridgeEvent::HudShown);
}

pub fn hide<R: Runtime>(app: &AppHandle<R>) {
    let Some(window) = app.get_webview_window(LABEL) else {
        return;
    };
    if let Err(err) = window.hide() {
        log::warn!("could not hide HUD: {err}");
    }
}

fn create<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<WebviewWindow<R>> {
    let url = app.state::<AppState>().origin.join(PATH);
    let builder = bridged_builder(app, LABEL, WebviewUrl::External(url))
        .title(TITLE)
        .inner_size(SIZE.0, SIZE.1)
        .visible(false)
        .center();
    let window = chrome::hud_window(builder).build()?;
    hide_on_blur(app, &window);
    Ok(window)
}

fn hide_on_blur<R: Runtime>(app: &AppHandle<R>, window: &WebviewWindow<R>) {
    let app = app.clone();
    window.on_window_event(move |event| match event {
        WindowEvent::Focused(false) => hide(&app),
        WindowEvent::CloseRequested { api, .. } => {
            api.prevent_close();
            hide(&app);
        }
        _ => {}
    });
}
