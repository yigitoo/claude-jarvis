//! The corner orb: Jarvis, small and live, in the bottom-right corner of the active screen while
//! another app is in front (the web app calls `showOrb` after it opens WhatsApp, Spotify or a
//! page). It loads `<daemon>/orb`, floats over every app and Space like the voice pill, and never
//! takes focus; a click on it brings the HUD back, and the page hides it again (`hideOrb`).

use tauri::{AppHandle, Manager, PhysicalPosition, Runtime, WebviewUrl, WebviewWindow};

use super::{bridged_builder, chrome, voice_pill};
use crate::state::AppState;

pub const LABEL: &str = "orb";
const PATH: &str = "/orb";
const TITLE: &str = "Jarvis Orb";
/// The page's orb is 112 px, with room for its glow.
const SIZE: (f64, f64) = (152.0, 152.0);
/// Distance from the work area's right and bottom edges (logical px).
const MARGIN: f64 = 20.0;

pub fn show<R: Runtime>(app: &AppHandle<R>) {
    let window = match app.get_webview_window(LABEL) {
        Some(window) => window,
        None => match create(app) {
            Ok(window) => window,
            Err(err) => {
                log::error!("could not create the corner orb: {err}");
                return;
            }
        },
    };
    if let Err(err) = place(app, &window) {
        log::warn!("could not place the corner orb: {err}");
    }
    // show() only: the app the user just opened keeps focus.
    if let Err(err) = window.show() {
        log::warn!("could not show the corner orb: {err}");
    }
}

pub fn hide<R: Runtime>(app: &AppHandle<R>) {
    let Some(window) = app.get_webview_window(LABEL) else {
        return;
    };
    if let Err(err) = window.hide() {
        log::warn!("could not hide the corner orb: {err}");
    }
}

fn create<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<WebviewWindow<R>> {
    let url = app.state::<AppState>().origin.join(PATH);
    let builder = bridged_builder(app, LABEL, WebviewUrl::External(url))
        .title(TITLE)
        .inner_size(SIZE.0, SIZE.1)
        .visible(false);
    let window = chrome::voice_pill_window(builder).build()?;
    chrome::float_over_everything(&window);
    Ok(window)
}

fn place<R: Runtime>(app: &AppHandle<R>, window: &WebviewWindow<R>) -> tauri::Result<()> {
    let Some(monitor) = voice_pill::active_monitor(app) else {
        return Ok(());
    };
    let area = monitor.work_area();
    let (x, y) = bottom_right(
        (area.position.x, area.position.y),
        (area.size.width, area.size.height),
        monitor.scale_factor(),
    );
    window.set_position(PhysicalPosition::new(x, y))
}

/// Top-left corner of the orb window, MARGIN in from the work area's bottom-right corner.
fn bottom_right(origin: (i32, i32), area: (u32, u32), scale: f64) -> (i32, i32) {
    let scale = scale.max(1.0);
    let inset = |a: u32, s: f64| i64::from(a) - ((s + MARGIN) * scale).round() as i64;
    let x = i64::from(origin.0) + inset(area.0, SIZE.0);
    let y = i64::from(origin.1) + inset(area.1, SIZE.1);
    (
        i32::try_from(x.max(i64::from(origin.0))).unwrap_or(origin.0),
        i32::try_from(y.max(i64::from(origin.1))).unwrap_or(origin.1),
    )
}

#[cfg(test)]
mod tests {
    use super::bottom_right;

    #[test]
    fn sits_in_the_bottom_right_of_the_work_area() {
        // 1440x900 at scale 1: 1440 - 152 - 20.
        assert_eq!(bottom_right((0, 0), (1440, 900), 1.0), (1268, 728));
        // Retina work area under a 33 pt menu bar.
        assert_eq!(bottom_right((0, 66), (3024, 1898), 2.0), (2680, 1620));
        // A screen to the left.
        assert_eq!(bottom_right((-1920, 0), (1920, 1080), 1.0), (-172, 908));
    }

    #[test]
    fn never_leaves_a_tiny_area() {
        assert_eq!(bottom_right((10, 10), (50, 50), 1.0), (10, 10));
    }
}
