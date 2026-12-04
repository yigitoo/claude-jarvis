//! Background daemon watcher: probes health on an interval and moves the main window between
//! onboarding and the daemon web app as the daemon comes and goes.

use std::{thread, time::Duration};

use tauri::{AppHandle, Emitter, Manager, Runtime};

use crate::{
    daemon::{probe, DaemonStatus},
    state::{AppState, MainView},
    windows::{hud, main_window, voice_pill},
};

const INTERVAL: Duration = Duration::from_secs(3);
/// Event the onboarding page listens to (ui/src/ipc.ts DAEMON_STATUS_EVENT).
pub const DAEMON_STATUS_EVENT: &str = "daemon-status";

pub fn start<R: Runtime>(app: AppHandle<R>) {
    let spawned = thread::Builder::new()
        .name("daemon-watcher".into())
        .spawn(move || loop {
            check_now(&app);
            thread::sleep(INTERVAL);
        });
    if let Err(err) = spawned {
        log::error!("could not start daemon watcher: {err}");
    }
}

/// Probes once (blocking) and applies the result.
pub fn check_now<R: Runtime>(app: &AppHandle<R>) -> DaemonStatus {
    let state = app.state::<AppState>();
    let status = probe(&state.origin);
    let was_reachable = state.is_daemon_reachable();
    if state.replace_status(status.clone()) {
        if let Err(err) = app.emit_to(main_window::LABEL, DAEMON_STATUS_EVENT, &status) {
            log::warn!("could not emit daemon status: {err}");
        }
    }
    route_main_window(app, &status);
    if status.reachable && !was_reachable {
        prewarm_voice_pill(app);
    }
    status
}

/// The pill page comes from the daemon, so it is (re)loaded each time the daemon comes up:
/// hidden and ready before the first talk key press.
fn prewarm_voice_pill<R: Runtime>(app: &AppHandle<R>) {
    let handle = app.clone();
    if let Err(err) = app.run_on_main_thread(move || voice_pill::prewarm(&handle)) {
        log::warn!("could not prewarm the voice pill: {err}");
    }
}

/// Daemon up and onboarding done -> web app. Daemon gone -> onboarding (and hide the HUD).
fn route_main_window<R: Runtime>(app: &AppHandle<R>, status: &DaemonStatus) {
    let state = app.state::<AppState>();
    match (status.reachable, state.view()) {
        (true, MainView::Onboarding) if state.config().onboarded => main_window::show_daemon(app),
        (false, MainView::Daemon) => {
            hud::hide(app);
            main_window::show_onboarding(app);
        }
        _ => {}
    }
}
