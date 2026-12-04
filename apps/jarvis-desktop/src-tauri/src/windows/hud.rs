//! The HUD: a small Spotlight-style panel that loads `<daemon>/hud`, shown with the global
//! shortcut and hidden again on blur or Escape (Escape is handled by the bridge script).

use tauri::{
    AppHandle, Manager, PhysicalPosition, Runtime, WebviewUrl, WebviewWindow, WindowEvent,
};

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
    if let Err(err) = centre(app, &window) {
        log::warn!("could not center HUD: {err}");
    }
    reveal(&window);
    bridge::dispatch(app, &[LABEL], BridgeEvent::HudShown);
}

/// Centres the HUD on its screen with its fixed size. On Linux a window that has never been shown
/// reports a made-up outer size (380x240 for this 680x420 window in a real run under Xvfb), and
/// `center()` then put the first HUD at (530,330) instead of (380,240) on a 1440x900 screen.
fn centre<R: Runtime>(app: &AppHandle<R>, window: &WebviewWindow<R>) -> tauri::Result<()> {
    let Some(monitor) = window.current_monitor()?.or(app.primary_monitor()?) else {
        return window.center();
    };
    let area = monitor.work_area();
    let (x, y) = centred(
        (area.position.x, area.position.y),
        (area.size.width, area.size.height),
        physical_size(monitor.scale_factor()),
    );
    window.set_position(PhysicalPosition::new(x, y))
}

/// The HUD's size in physical pixels (a few hundred: far inside u32).
fn physical_size(scale: f64) -> (u32, u32) {
    let scale = scale.max(1.0);
    (
        (SIZE.0 * scale).round() as u32,
        (SIZE.1 * scale).round() as u32,
    )
}

/// Top-left corner that centres `size` in the area.
fn centred(origin: (i32, i32), area: (u32, u32), size: (u32, u32)) -> (i32, i32) {
    let offset = |o: i32, a: u32, s: u32| {
        let v = i64::from(o) + (i64::from(a) - i64::from(s)) / 2;
        i32::try_from(v).unwrap_or(o)
    };
    (
        offset(origin.0, area.0, size.0),
        offset(origin.1, area.1, size.1),
    )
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

#[cfg(test)]
mod tests {
    use super::{centred, physical_size};

    #[test]
    fn an_unrealized_hud_is_centred_with_its_own_size() {
        // 1440x900 screen (the Xvfb run), scale 1: the 680x420 HUD at (380, 240).
        assert_eq!(centred((0, 0), (1440, 900), physical_size(1.0)), (380, 240));
        // Retina: 1512x949 work area under a 33 px menu bar, at 2x.
        assert_eq!(physical_size(2.0), (1360, 840));
        assert_eq!(
            centred((0, 66), (3024, 1898), physical_size(2.0)),
            (832, 595)
        );
        // A second screen to the left.
        assert_eq!(centred((-1920, 0), (1920, 1080), (680, 420)), (-1300, 330));
    }
}
