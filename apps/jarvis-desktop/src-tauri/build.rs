//! Declares the app's own IPC commands so every one needs an explicit permission.
include!("src/ipc_manifest.rs");

fn main() {
    let commands: Vec<&str> = ONBOARDING_COMMANDS.iter().chain(BRIDGE_COMMANDS).copied().collect();
    let manifest = tauri_build::AppManifest::new().commands(&commands);
    if let Err(err) = tauri_build::try_build(tauri_build::Attributes::new().app_manifest(manifest)) {
        panic!("tauri-build failed: {err:#}");
    }
}
