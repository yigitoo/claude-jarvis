//! The main window: bundled onboarding page until the daemon answers, then the daemon's web app.

use std::sync::OnceLock;

use tauri::{AppHandle, Manager, Runtime, WebviewUrl, WebviewWindow, WindowEvent};
use url::Url;

use super::{bridged_builder, chrome, reveal};
use crate::state::{AppState, MainView};

pub const LABEL: &str = "main";
const TITLE: &str = "Jarvis";
const ONBOARDING_PAGE: &str = "index.html";
/// Where the onboarding page was first loaded from: tauri://localhost in a bundle, the
/// `tauri dev` server (http://127.0.0.1:1430) in development. Going back must reuse it.
static ONBOARDING_URL: OnceLock<Url> = OnceLock::new();
const DEFAULT_SIZE: (f64, f64) = (1180.0, 780.0);
/// Below this the web app's desktop layout (sidebar + content) stops fitting.
const MIN_SIZE: (f64, f64) = (760.0, 520.0);

pub fn create<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<WebviewWindow<R>> {
    let builder = bridged_builder(app, LABEL, WebviewUrl::App(ONBOARDING_PAGE.into()))
        .title(TITLE)
        .inner_size(DEFAULT_SIZE.0, DEFAULT_SIZE.1)
        .min_inner_size(MIN_SIZE.0, MIN_SIZE.1)
        .center();
    let window = chrome::main_window(builder).build()?;
    if let Ok(url) = window.url() {
        let _ = ONBOARDING_URL.set(url);
    }
    hide_instead_of_close(&window);
    Ok(window)
}

/// Closing the main window keeps Jarvis running in the tray / dock, like other menu bar apps.
fn hide_instead_of_close<R: Runtime>(window: &WebviewWindow<R>) {
    let handle = window.clone();
    window.on_window_event(move |event| {
        if let WindowEvent::CloseRequested { api, .. } = event {
            api.prevent_close();
            if let Err(err) = handle.hide() {
                log::warn!("could not hide main window: {err}");
            }
        }
    });
}

pub fn get<R: Runtime>(app: &AppHandle<R>) -> Option<WebviewWindow<R>> {
    app.get_webview_window(LABEL)
}

pub fn show<R: Runtime>(app: &AppHandle<R>) {
    match get(app) {
        Some(window) => reveal(&window),
        None => log::warn!("main window is missing"),
    }
}

/// Loads `url` (a daemon page) in the main window.
pub fn show_daemon_url<R: Runtime>(app: &AppHandle<R>, url: Url) {
    navigate(app, url, MainView::Daemon);
}

/// Loads the daemon web app root.
pub fn show_daemon<R: Runtime>(app: &AppHandle<R>) {
    let url = app.state::<AppState>().origin.join("/");
    show_daemon_url(app, url);
}

pub fn show_onboarding<R: Runtime>(app: &AppHandle<R>) {
    let Some(window) = get(app) else { return };
    // The bundled page's URL is whatever Tauri served first; rebuild it from the current one.
    let url = ONBOARDING_URL.get().cloned().or_else(|| {
        window
            .url()
            .ok()
            .and_then(|current| onboarding_url(&current))
    });
    match url {
        Some(url) => navigate(app, url, MainView::Onboarding),
        None => log::warn!("cannot resolve onboarding page URL"),
    }
}

fn onboarding_url(current: &Url) -> Option<Url> {
    let scheme = current.scheme();
    let base = if scheme == "tauri" || current.host_str() == Some("tauri.localhost") {
        current.clone()
    } else if cfg!(windows) {
        Url::parse("http://tauri.localhost/").ok()?
    } else {
        Url::parse("tauri://localhost/").ok()?
    };
    base.join(ONBOARDING_PAGE).ok()
}

fn navigate<R: Runtime>(app: &AppHandle<R>, url: Url, view: MainView) {
    let Some(window) = get(app) else { return };
    log::info!(
        "main window -> {view:?} ({})",
        url.origin().ascii_serialization()
    );
    match window.navigate(url) {
        Ok(()) => app.state::<AppState>().set_view(view),
        Err(err) => log::warn!("main window navigation failed: {err}"),
    }
}

pub fn reload<R: Runtime>(app: &AppHandle<R>) {
    if let Some(window) = get(app) {
        if let Err(err) = window.reload() {
            log::warn!("reload failed: {err}");
        }
    }
}

/// Dock badge with the number of pending approvals (macOS; no-op where unsupported).
pub fn set_badge<R: Runtime>(app: &AppHandle<R>, count: u32) {
    let Some(window) = get(app) else { return };
    let badge = (count > 0).then_some(i64::from(count));
    if let Err(err) = window.set_badge_count(badge) {
        log::debug!("badge not supported here: {err}");
    }
}
