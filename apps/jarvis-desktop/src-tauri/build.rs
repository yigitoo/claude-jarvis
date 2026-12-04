//! Declares the app's own IPC commands so every one needs an explicit permission.
include!("src/ipc_manifest.rs");

fn main() {
    // AppManifest wants a 'static slice; leaking one small Vec in a build script is fine.
    let commands: &'static [&'static str] = Box::leak(
        ONBOARDING_COMMANDS
            .iter()
            .chain(BRIDGE_COMMANDS)
            .copied()
            .collect::<Vec<_>>()
            .into_boxed_slice(),
    );
    let manifest = tauri_build::AppManifest::new().commands(commands);
    if let Err(err) = tauri_build::try_build(tauri_build::Attributes::new().app_manifest(manifest))
    {
        panic!("tauri-build failed: {err:#}");
    }
}
