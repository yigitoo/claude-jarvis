//! The voice pill: a small frameless window at the top centre of the active screen, just under
//! the menu bar, that loads `<daemon>/voice` while the web app is in voice mode. It never takes
//! focus; a click on it reaches the page (which ends voice mode through the bridge).

use tauri::{AppHandle, Manager, Monitor, PhysicalPosition, Runtime, WebviewUrl, WebviewWindow};

use super::{bridged_builder, chrome, main_window};
use crate::{state::AppState, voice::VoiceState};

pub const LABEL: &str = "voice";
const PATH: &str = "/voice";
const TITLE: &str = "Jarvis Voice";
/// The page's compact pill is 136x32 (apps/jarvis-app pill/pillSizes.ts `compact`), centred with
/// room for its contact shadow and the 0.9 -> 1 enter spring's overshoot.
const SIZE: (f64, f64) = (168.0, 56.0);

/// Shows the pill for any state but `Off`, hides it for `Off`. The page reads the state itself
/// (bridge `getState` on load, then `voice-state` events).
pub fn apply<R: Runtime>(app: &AppHandle<R>, state: VoiceState) {
    if state == VoiceState::Off {
        hide(app);
        return;
    }
    let window = match app.get_webview_window(LABEL) {
        Some(window) => window,
        None => match create(app) {
            Ok(window) => window,
            Err(err) => {
                log::error!("could not create voice pill: {err}");
                return;
            }
        },
    };
    if let Err(err) = place(app, &window) {
        log::warn!("could not place voice pill: {err}");
    }
    // show() only: the pill must not take focus from the app the user is in.
    if let Err(err) = window.show() {
        log::warn!("could not show voice pill: {err}");
    }
}

fn hide<R: Runtime>(app: &AppHandle<R>) {
    let Some(window) = app.get_webview_window(LABEL) else {
        return;
    };
    if let Err(err) = window.hide() {
        log::warn!("could not hide voice pill: {err}");
    }
}

fn create<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<WebviewWindow<R>> {
    let url = app.state::<AppState>().origin.join(PATH);
    let builder = bridged_builder(app, LABEL, WebviewUrl::External(url))
        .title(TITLE)
        .inner_size(SIZE.0, SIZE.1)
        .visible(false);
    chrome::voice_pill_window(builder).build()
}

/// The screen with the pointer, else the main window's, else the primary one.
fn active_monitor<R: Runtime>(app: &AppHandle<R>) -> Option<Monitor> {
    let under_pointer = app
        .cursor_position()
        .ok()
        .and_then(|p| app.monitor_from_point(p.x, p.y).ok().flatten());
    under_pointer
        .or_else(|| main_window::get(app).and_then(|w| w.current_monitor().ok().flatten()))
        .or_else(|| app.primary_monitor().ok().flatten())
}

/// Top centre of the monitor's work area, which on macOS starts below the menu bar.
fn place<R: Runtime>(app: &AppHandle<R>, window: &WebviewWindow<R>) -> tauri::Result<()> {
    let Some(monitor) = active_monitor(app) else {
        return Ok(());
    };
    let area = monitor.work_area();
    let size = window.outer_size()?;
    let (x, y) = top_centre(
        (area.position.x, area.position.y),
        (area.size.width, area.size.height),
        size.width,
    );
    window.set_position(PhysicalPosition::new(x, y))
}

fn top_centre(origin: (i32, i32), area: (u32, u32), width: u32) -> (i32, i32) {
    let free = i64::from(area.0) - i64::from(width);
    let x = i64::from(origin.0) + free / 2;
    (i32::try_from(x).unwrap_or(origin.0), origin.1)
}

#[cfg(test)]
mod tests {
    use super::top_centre;

    #[test]
    fn centres_on_the_work_area_top_edge() {
        // 1512x949 work area starting under a 33 px menu bar, pill 472 px wide (2x).
        assert_eq!(top_centre((0, 33), (1512, 949), 472), (520, 33));
        // A second screen to the left of the main one.
        assert_eq!(top_centre((-1920, 0), (1920, 1080), 472), (-1196, 0));
    }
}
