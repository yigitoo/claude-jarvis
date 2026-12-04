//! Window construction and the behaviour shared by the main window, the HUD and the voice pill.

pub mod chrome;
pub mod hud;
pub mod main_window;
pub mod voice_pill;

use tauri::{AppHandle, Manager, Runtime, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use tauri_plugin_opener::OpenerExt;
use url::Url;

use crate::{
    bridge,
    config::DaemonOrigin,
    nav_policy::{decide, Navigation},
    state::AppState,
};

/// Labels of windows that load daemon pages (and so get the bridge).
pub const BRIDGE_WINDOWS: &[&str] = &[main_window::LABEL, hud::LABEL, voice_pill::LABEL];

/// A window builder for pages that may show daemon content: bridge script + navigation guard.
pub fn bridged_builder<'a, R: Runtime>(
    app: &'a AppHandle<R>,
    label: &str,
    url: WebviewUrl,
) -> WebviewWindowBuilder<'a, R, AppHandle<R>> {
    let origin = app.state::<AppState>().origin.clone();
    let version = app.package_info().version.to_string();
    WebviewWindowBuilder::new(app, label, url)
        .initialization_script(bridge::init_script(label, &origin, &version))
        .on_navigation(navigation_guard(app.clone(), origin))
}

/// Navigation guard: same-origin daemon pages and bundled pages stay, web links open outside.
fn navigation_guard<R: Runtime>(
    app: AppHandle<R>,
    origin: DaemonOrigin,
) -> impl Fn(&Url) -> bool + Send + 'static {
    move |url: &Url| match decide(url, &origin) {
        Navigation::Allow => true,
        Navigation::OpenExternally => {
            if let Err(err) = app.opener().open_url(url.as_str(), None::<&str>) {
                log::warn!("could not open {url} externally: {err}");
            }
            false
        }
        Navigation::Block => {
            log::warn!("blocked navigation to {url}");
            false
        }
    }
}

/// Show, unminimize and focus a window, logging (not failing) on platform errors.
pub fn reveal<R: Runtime>(window: &WebviewWindow<R>) {
    let results = [window.unminimize(), window.show(), window.set_focus()];
    for err in results.into_iter().filter_map(Result::err) {
        log::warn!("could not reveal window {}: {err}", window.label());
    }
}

/// True if any of this app's windows has keyboard focus.
pub fn app_has_focus<R: Runtime>(app: &AppHandle<R>) -> bool {
    app.webview_windows()
        .values()
        .any(|w| w.is_focused().unwrap_or(false))
}
