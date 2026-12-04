//! IPC commands. Every command is listed in ipc_manifest.rs and needs an explicit permission.

pub mod bridge;
pub mod onboarding;

/// Commands return human-readable errors; the UI shows them as-is.
pub type CommandResult<T> = Result<T, String>;

fn to_message(err: impl std::fmt::Display) -> String {
    err.to_string()
}
