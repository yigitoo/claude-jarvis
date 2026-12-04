//! Window construction and the behaviour shared by the main window, the HUD and the voice pill.

pub mod chrome;
pub mod hud;
pub mod main_window;
pub mod voice_pill;

use tauri::{
    webview::{PermissionKind, PermissionResponse},
    AppHandle, Manager, Runtime, WebviewUrl, WebviewWindow, WebviewWindowBuilder,
};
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
        .on_permission_request(|_, kind| media_permission(kind, cfg!(target_os = "linux")))
}

/// Microphone and camera for these windows. They can only show bundled pages or the daemon's
/// (the navigation guard), and they need both: dictation, the talk key and the pill's levels use
/// the microphone, "look at this" and gestures the camera. WKWebView grants a page's request on
/// its own (wry's default), but WebKitGTK denies any request nobody answers, so on Linux every
/// getUserMedia failed with NotAllowedError and the talk key could never record (found in a real
/// run under Xvfb with a PulseAudio microphone). Elsewhere the platform default stays.
fn media_permission(kind: PermissionKind, linux: bool) -> PermissionResponse {
    match kind {
        PermissionKind::Microphone | PermissionKind::Camera if linux => PermissionResponse::Allow,
        _ => PermissionResponse::Default,
    }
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

#[cfg(test)]
mod tests {
    use super::media_permission;
    use tauri::webview::{PermissionKind, PermissionResponse};

    #[test]
    fn linux_grants_microphone_and_camera_to_jarvis_windows() {
        assert!(matches!(
            media_permission(PermissionKind::Microphone, true),
            PermissionResponse::Allow
        ));
        assert!(matches!(
            media_permission(PermissionKind::Camera, true),
            PermissionResponse::Allow
        ));
    }

    #[test]
    fn everything_else_keeps_the_platform_default() {
        for kind in [
            PermissionKind::DisplayCapture,
            PermissionKind::Geolocation,
            PermissionKind::Notifications,
        ] {
            assert!(matches!(
                media_permission(kind, true),
                PermissionResponse::Default
            ));
        }
        assert!(matches!(
            media_permission(PermissionKind::Microphone, false),
            PermissionResponse::Default
        ));
        assert!(matches!(
            media_permission(PermissionKind::Camera, false),
            PermissionResponse::Default
        ));
    }
}
