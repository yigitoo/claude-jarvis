//! The voice pill: a small frameless window at the top centre of the active screen, just under
//! the menu bar (or the notch), that loads `<daemon>/voice`. It shows whenever voice mode is on,
//! in any Jarvis window or from the talk key (talk.rs), even while every other Jarvis window is
//! hidden. It never takes focus; a click on the pill itself reaches the page.
//!
//! It is created hidden as soon as the daemon answers (`prewarm`), so the first show is instant
//! and the page is already listening for the talk key.

use tauri::{AppHandle, Manager, Monitor, PhysicalPosition, Runtime, WebviewUrl, WebviewWindow};

use super::{bridged_builder, chrome, main_window};
use crate::{state::AppState, voice::VoiceState};

pub const LABEL: &str = "voice";
const PATH: &str = "/voice";
const TITLE: &str = "Jarvis Voice";
/// The page's compact pill is 136x32 (apps/jarvis-app pill/pillSizes.ts `compact`), centred with
/// room for its contact shadow and the 0.9 -> 1 enter spring's overshoot.
const SIZE: (f64, f64) = (168.0, 56.0);
/// When the work area starts at the very top of the screen (menu bar hidden, or no top panel),
/// keep the pill this far down (logical px) so a MacBook notch can't cover it.
const NOTCH_SAFE_TOP: f64 = 38.0;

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

/// True once the pill window exists (its page then handles the talk key).
pub fn is_ready<R: Runtime>(app: &AppHandle<R>) -> bool {
    app.get_webview_window(LABEL).is_some()
}

/// Creates the pill window hidden, or reloads it if it exists (the daemon came back, so a page
/// loaded while it was down is an error page). Call on the main thread.
pub fn prewarm<R: Runtime>(app: &AppHandle<R>) {
    match app.get_webview_window(LABEL) {
        Some(window) => {
            if let Err(err) = window.reload() {
                log::warn!("could not reload voice pill: {err}");
            }
        }
        None => {
            if let Err(err) = create(app) {
                log::error!("could not create voice pill: {err}");
            }
        }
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
    let window = chrome::voice_pill_window(builder).build()?;
    chrome::float_over_everything(&window);
    Ok(window)
}

/// The screen with the pointer, else the main window's, else the primary one.
pub(crate) fn active_monitor<R: Runtime>(app: &AppHandle<R>) -> Option<Monitor> {
    let under_pointer = app
        .cursor_position()
        .ok()
        .and_then(|p| app.monitor_from_point(p.x, p.y).ok().flatten());
    under_pointer
        .or_else(|| main_window::get(app).and_then(|w| w.current_monitor().ok().flatten()))
        .or_else(|| app.primary_monitor().ok().flatten())
}

/// Top centre of the monitor's work area, which on macOS starts below the menu bar (as tall as
/// the notch on notched MacBooks).
fn place<R: Runtime>(app: &AppHandle<R>, window: &WebviewWindow<R>) -> tauri::Result<()> {
    let Some(monitor) = active_monitor(app) else {
        return Ok(());
    };
    let area = monitor.work_area();
    let (x, y) = top_centre(
        (area.position.x, area.position.y),
        (area.size.width, area.size.height),
        pill_width(monitor.scale_factor()),
    );
    let y = notch_safe_top(
        y,
        monitor.position().y,
        monitor.scale_factor(),
        cfg!(target_os = "macos"),
    );
    window.set_position(PhysicalPosition::new(x, y))
}

fn top_centre(origin: (i32, i32), area: (u32, u32), width: u32) -> (i32, i32) {
    let free = i64::from(area.0) - i64::from(width);
    let x = i64::from(origin.0) + free / 2;
    (i32::try_from(x).unwrap_or(origin.0), origin.1)
}

/// The pill's width in physical pixels, from its fixed size. On Linux a window that has never
/// been shown reports a made-up outer size (0 wide for the pill in a real run under Xvfb), so the
/// first placement put the pill's left edge at the centre of the screen (x = 720 of 1440).
fn pill_width(scale: f64) -> u32 {
    // A few hundred pixels at most: far inside u32.
    (SIZE.0 * scale.max(1.0)).round() as u32
}

/// On macOS, a work area that starts at the screen's top edge means the menu bar is hidden
/// (auto-hide, or a full-screen space); move the pill below where a notch would be.
fn notch_safe_top(work_top: i32, screen_top: i32, scale: f64, macos: bool) -> i32 {
    if !macos || work_top > screen_top {
        return work_top;
    }
    // Rounded logical -> physical; the result is a few dozen pixels, far inside i32.
    let inset = (NOTCH_SAFE_TOP * scale.max(1.0)).round() as i32;
    screen_top.saturating_add(inset)
}

#[cfg(test)]
mod tests {
    use super::{notch_safe_top, pill_width, top_centre};

    #[test]
    fn the_pill_is_placed_with_its_own_fixed_size() {
        // 1440 px wide screen at scale 1 (the Xvfb run): x = (1440 - 168) / 2.
        assert_eq!(pill_width(1.0), 168);
        assert_eq!(top_centre((0, 0), (1440, 900), pill_width(1.0)), (636, 0));
        assert_eq!(pill_width(2.0), 336);
    }

    #[test]
    fn centres_on_the_work_area_top_edge() {
        // 1512x949 work area starting under a 33 px menu bar, pill 472 px wide (2x).
        assert_eq!(top_centre((0, 33), (1512, 949), 472), (520, 33));
        // A second screen to the left of the main one.
        assert_eq!(top_centre((-1920, 0), (1920, 1080), 472), (-1196, 0));
    }

    #[test]
    fn a_pill_wider_than_the_area_stays_centred() {
        assert_eq!(top_centre((100, 0), (100, 50), 200), (50, 0));
    }

    #[test]
    fn keeps_clear_of_the_notch_when_the_menu_bar_is_hidden() {
        // Menu bar visible: the work area already starts below it (and the notch).
        assert_eq!(notch_safe_top(74, 0, 2.0, true), 74);
        // Auto-hidden menu bar on a 2x notched screen: 38 pt down.
        assert_eq!(notch_safe_top(0, 0, 2.0, true), 76);
        // A screen above the main one (negative y).
        assert_eq!(notch_safe_top(-1080, -1080, 1.0, true), -1042);
        // Elsewhere there is no notch: the work area's top is used as is.
        assert_eq!(notch_safe_top(0, 0, 1.0, false), 0);
    }
}
