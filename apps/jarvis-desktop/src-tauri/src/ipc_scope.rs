//! Every IPC grant the app makes, in one place (there are no static capability files).
//!
//!   onboarding    -> the bundled page in the main window (local origin): onboarding commands
//!                    plus the two core permissions it uses (status events, window dragging).
//!   daemon-bridge -> pages from the configured daemon origin, and no other remote origin,
//!                    in the main window, the HUD and the voice pill: the bridge commands, plus
//!                    the notification plugin's read-only permission check.
//!
//! The daemon address is user-configurable, which is why grants are built at startup.

use tauri::{ipc::CapabilityBuilder, AppHandle, Manager, Runtime};

use crate::{
    config::DaemonOrigin,
    ipc_manifest::{BRIDGE_COMMANDS, ONBOARDING_COMMANDS},
    windows::{main_window, BRIDGE_WINDOWS},
};

const ONBOARDING_CAPABILITY: &str = "onboarding";
const BRIDGE_CAPABILITY: &str = "daemon-bridge";
const ONBOARDING_CORE_PERMISSIONS: &[&str] = &[
    "core:event:allow-listen",
    "core:event:allow-unlisten",
    "core:window:allow-start-dragging",
];
/// The notification plugin's init script asks this in every window on load; refusing it left an
/// unhandled rejection in the console of each daemon page. Read-only: sending stays native-only.
const BRIDGE_PLUGIN_PERMISSIONS: &[&str] = &["notification:allow-is-permission-granted"];

/// `desktop_notify` -> `allow-desktop-notify` (the permission tauri-build generates).
fn permission_for(command: &str) -> String {
    format!("allow-{}", command.replace('_', "-"))
}

fn with_commands(capability: CapabilityBuilder, commands: &[&str]) -> CapabilityBuilder {
    commands.iter().fold(capability, |cap, command| {
        cap.permission(permission_for(command))
    })
}

pub fn grant_all<R: Runtime>(app: &AppHandle<R>, origin: &DaemonOrigin) -> tauri::Result<()> {
    let onboarding = ONBOARDING_CORE_PERMISSIONS.iter().fold(
        with_commands(
            CapabilityBuilder::new(ONBOARDING_CAPABILITY).window(main_window::LABEL),
            ONBOARDING_COMMANDS,
        ),
        |cap, permission| cap.permission(*permission),
    );
    app.add_capability(onboarding)?;

    let bridge = CapabilityBuilder::new(BRIDGE_CAPABILITY)
        .remote(origin.ipc_pattern())
        .windows(BRIDGE_WINDOWS.iter().copied());
    let bridge = BRIDGE_PLUGIN_PERMISSIONS
        .iter()
        .fold(with_commands(bridge, BRIDGE_COMMANDS), |cap, permission| cap.permission(*permission));
    app.add_capability(bridge)
}

#[cfg(test)]
mod tests {
    use super::permission_for;

    #[test]
    fn maps_command_to_generated_permission() {
        assert_eq!(
            permission_for("desktop_set_pending_approvals"),
            "allow-desktop-set-pending-approvals"
        );
    }
}
