//! Jarvis desktop: a native shell around the local Jarvis daemon's web app.

mod actions;
mod bridge;
mod commands;
mod config;
mod daemon;
mod deep_link;
mod ipc_manifest;
mod ipc_scope;
mod local_pair;
mod menu;
mod nav_policy;
mod notifications;
mod pairing;
mod setup;
mod shortcuts;
mod state;
mod talk;
mod tray;
mod voice;
mod watcher;
mod windows;

use tauri::{AppHandle, RunEvent, Runtime};

pub fn run() {
    let app = tauri::Builder::default()
        // Must be first: a second launch (or a jarvis:// link) focuses the running instance.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            actions::perform(app, actions::Action::ShowMain);
        }))
        .plugin(tauri_plugin_deep_link::init())
        .plugin(
            tauri_plugin_log::Builder::new()
                .level(log::LevelFilter::Info)
                .build(),
        )
        .plugin(
            tauri_plugin_window_state::Builder::default()
                .with_denylist(&[windows::hud::LABEL, windows::voice_pill::LABEL])
                .build(),
        )
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            None,
        ))
        .plugin(tauri_plugin_opener::init())
        .plugin(shortcuts::plugin())
        .on_menu_event(|app, event| {
            if let Some(action) = actions::Action::from_id(event.id().as_ref()) {
                actions::perform(app, action);
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::onboarding::onboarding_info,
            commands::onboarding::check_daemon,
            commands::onboarding::open_daemon,
            commands::onboarding::pair_with_code,
            commands::onboarding::pair_this_computer,
            commands::onboarding::set_daemon_url,
            commands::onboarding::open_setup_guide,
            commands::bridge::desktop_notify,
            commands::bridge::desktop_set_pending_approvals,
            commands::bridge::desktop_hide_hud,
            commands::bridge::desktop_show_main,
            commands::bridge::desktop_show_onboarding,
            commands::bridge::desktop_state,
            commands::bridge::desktop_set_voice_state,
            commands::bridge::desktop_submit_voice_command,
            commands::bridge::desktop_set_talk_hotkey,
            commands::bridge::desktop_show_orb,
            commands::bridge::desktop_hide_orb,
        ])
        .setup(|app| setup::run(app.handle()).map_err(Into::into))
        .build(tauri::generate_context!());

    let app = match app {
        Ok(app) => app,
        Err(err) => {
            eprintln!("jarvis-desktop failed to start: {err}");
            std::process::exit(1);
        }
    };
    app.run(on_run_event);
}

fn on_run_event<R: Runtime>(app: &AppHandle<R>, event: RunEvent) {
    if is_dock_reopen(&event) {
        actions::perform(app, actions::Action::ShowMain);
    }
}

/// Clicking the Dock icon while no window is visible (macOS only).
fn is_dock_reopen(event: &RunEvent) -> bool {
    #[cfg(target_os = "macos")]
    {
        matches!(
            event,
            RunEvent::Reopen {
                has_visible_windows: false,
                ..
            }
        )
    }
    #[cfg(not(target_os = "macos"))]
    {
        let _ = event;
        false
    }
}
