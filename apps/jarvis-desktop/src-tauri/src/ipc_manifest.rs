// Single source of truth for the app's own IPC commands. Included by build.rs (to generate
// one `allow-<command>` permission per command) and by the crate (to grant them at runtime).

/// Commands the bundled onboarding page may call (local origin only, see capabilities/).
pub const ONBOARDING_COMMANDS: &[&str] = &[
    "check_daemon",
    "onboarding_info",
    "open_daemon",
    "pair_with_code",
    "pair_this_computer",
    "set_daemon_url",
    "open_setup_guide",
];

/// Commands the daemon-served web app may call through `window.__JARVIS_DESKTOP__`
/// (granted only to the configured daemon origin, see ipc_scope.rs).
pub const BRIDGE_COMMANDS: &[&str] = &[
    "desktop_notify",
    "desktop_set_pending_approvals",
    "desktop_hide_hud",
    "desktop_show_main",
    "desktop_show_onboarding",
    "desktop_state",
    "desktop_set_voice_state",
    "desktop_submit_voice_command",
    "desktop_set_talk_hotkey",
    "desktop_show_orb",
    "desktop_hide_orb",
];
