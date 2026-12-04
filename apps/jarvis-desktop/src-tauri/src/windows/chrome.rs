//! Native window chrome per platform: overlay titlebar, inset traffic lights and vibrancy on
//! macOS; plain decorated windows elsewhere.

use tauri::{
    window::{Effect, EffectState, EffectsBuilder},
    Runtime, WebviewWindow, WebviewWindowBuilder,
};

/// Distance of the traffic lights from the window's top-left corner (logical px). Matches
/// the 52 px drag region the onboarding page and the desktop layout reserve at the top.
#[cfg(target_os = "macos")]
const TRAFFIC_LIGHTS: (f64, f64) = (20.0, 26.0);
/// Corner radius of the HUD panel (logical px); the page uses the same value in CSS.
const HUD_RADIUS: f64 = 14.0;

pub fn main_window<'a, R: Runtime, M: tauri::Manager<R>>(
    builder: WebviewWindowBuilder<'a, R, M>,
) -> WebviewWindowBuilder<'a, R, M> {
    let effects = EffectsBuilder::new()
        .effect(Effect::Sidebar)
        .effect(Effect::Mica)
        .state(EffectState::FollowsWindowActiveState)
        .build();
    let builder = builder.transparent(true).effects(effects);
    #[cfg(target_os = "macos")]
    let builder = builder
        .title_bar_style(tauri::TitleBarStyle::Overlay)
        .hidden_title(true)
        .traffic_light_position(tauri::LogicalPosition::new(
            TRAFFIC_LIGHTS.0,
            TRAFFIC_LIGHTS.1,
        ));
    builder
}

/// The voice pill: frameless, transparent, shadowless (the page draws its own edge), above
/// other windows on every space, never focused, out of the taskbar. A first click still
/// reaches the page so the pill can be tapped to stop.
pub fn voice_pill_window<'a, R: Runtime, M: tauri::Manager<R>>(
    builder: WebviewWindowBuilder<'a, R, M>,
) -> WebviewWindowBuilder<'a, R, M> {
    let builder = builder
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .always_on_top(true)
        .skip_taskbar(true)
        // GTK sizes a non-resizable window by its content's request, not the size asked for: on
        // Linux the pill came up 200x200 instead of 168x56 (a real run under Xvfb), a big
        // transparent square over the top of the screen. Frameless, it has no handles anyway.
        .resizable(cfg!(target_os = "linux"))
        .maximizable(false)
        .minimizable(false)
        .visible_on_all_workspaces(true)
        .focused(false)
        .focusable(false);
    #[cfg(target_os = "macos")]
    let builder = builder.accept_first_mouse(true);
    builder
}

/// macOS: lifts the built pill above full-screen apps and keeps it on every Space. Tauri's
/// `always_on_top` is the floating level and `visible_on_all_workspaces` only joins all Spaces,
/// which is not enough over a full-screen app (that needs "full screen auxiliary"). The status
/// window level puts it with menu bar extras. Elsewhere `always_on_top` is all there is.
pub fn float_over_everything<R: Runtime>(window: &WebviewWindow<R>) {
    #[cfg(target_os = "macos")]
    {
        let handle = window.clone();
        let result = window.run_on_main_thread(move || {
            use objc2_app_kit::{NSStatusWindowLevel, NSWindow, NSWindowCollectionBehavior};
            let ptr = match handle.ns_window() {
                Ok(ptr) => ptr,
                Err(err) => {
                    log::warn!("voice pill has no NSWindow: {err}");
                    return;
                }
            };
            // SAFETY: ns_window() is the NSWindow tao created for this window. It is non-null and
            // stays alive while `handle` exists, and we are on the main thread as AppKit requires.
            let ns_window: &NSWindow = unsafe { &*ptr.cast::<NSWindow>() };
            ns_window.setCollectionBehavior(
                NSWindowCollectionBehavior::CanJoinAllSpaces
                    | NSWindowCollectionBehavior::FullScreenAuxiliary
                    | NSWindowCollectionBehavior::Stationary
                    | NSWindowCollectionBehavior::IgnoresCycle,
            );
            ns_window.setLevel(NSStatusWindowLevel);
            ns_window.setHidesOnDeactivate(false);
            ns_window.setCanHide(false);
        });
        if let Err(err) = result {
            log::warn!("could not raise the voice pill's window level: {err}");
        }
    }
    #[cfg(not(target_os = "macos"))]
    let _ = window;
}

pub fn hud_window<'a, R: Runtime, M: tauri::Manager<R>>(
    builder: WebviewWindowBuilder<'a, R, M>,
) -> WebviewWindowBuilder<'a, R, M> {
    let effects = EffectsBuilder::new()
        .effect(Effect::HudWindow)
        .effect(Effect::Acrylic)
        .state(EffectState::Active)
        .radius(HUD_RADIUS)
        .build();
    builder
        .decorations(false)
        .transparent(true)
        .shadow(true)
        .always_on_top(true)
        .skip_taskbar(true)
        .resizable(false)
        .visible_on_all_workspaces(true)
        .effects(effects)
}
