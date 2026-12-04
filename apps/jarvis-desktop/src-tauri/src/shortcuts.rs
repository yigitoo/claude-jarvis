//! System-wide keyboard shortcuts: the HUD (Option+Space) and the talk key (hold to talk,
//! Option+Shift+Space by default; see config.rs `TalkHotkeyConfig`).

use tauri::{AppHandle, Manager, Runtime};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Shortcut, ShortcutState};

use crate::{
    actions::{self, Action},
    config::TalkHotkeyConfig,
    state::AppState,
    talk::{self, KeyEdge},
};

/// Option+Space on macOS, Alt+Space elsewhere (Spotlight/Raycast-style launcher key).
pub const HUD_SHORTCUT: &str = "Alt+Space";

/// Bindings offered in the tray's "Talk Shortcut" menu (any other valid one can be set in
/// desktop.json or through the bridge). Ids are menu ids, see actions.rs.
pub const TALK_PRESETS: &[(&str, &str)] = &[
    ("talk-shortcut-alt-shift-space", "Alt+Shift+Space"),
    ("talk-shortcut-cmd-shift-space", "CmdOrCtrl+Shift+Space"),
    ("talk-shortcut-f13", "F13"),
];

pub fn plugin<R: Runtime>() -> tauri::plugin::TauriPlugin<R> {
    tauri_plugin_global_shortcut::Builder::new()
        .with_handler(|app, shortcut, event| {
            let edge = match event.state {
                ShortcutState::Pressed => KeyEdge::Pressed,
                ShortcutState::Released => KeyEdge::Released,
            };
            // Only two shortcuts are ever registered: the HUD's, and the talk key.
            if is_hud(shortcut) {
                if edge == KeyEdge::Pressed {
                    actions::perform(app, Action::ToggleHud);
                }
            } else {
                talk::on_key(app, edge);
            }
        })
        .build()
}

fn is_hud(shortcut: &Shortcut) -> bool {
    HUD_SHORTCUT
        .parse::<Shortcut>()
        .is_ok_and(|hud| hud.id() == shortcut.id())
}

/// Registration can fail if another app already owns the key; Jarvis keeps working without it.
pub fn register<R: Runtime>(app: &AppHandle<R>) {
    if let Err(err) = app.global_shortcut().register(HUD_SHORTCUT) {
        log::warn!("could not register {HUD_SHORTCUT} for the HUD (another app may use it): {err}");
    }
    let config = app.state::<AppState>().config().talk_hotkey;
    if let Err(err) = register_talk(app, &config) {
        log::warn!("{err}");
    }
}

/// Checks a talk key binding: it must parse, must not be the HUD's, and needs a modifier unless
/// it is a function key (a bare letter would swallow typing system-wide).
pub fn parse_talk_shortcut(binding: &str) -> Result<Shortcut, String> {
    let shortcut: Shortcut = binding
        .trim()
        .parse()
        .map_err(|err| format!("\"{binding}\" is not a shortcut ({err})."))?;
    if is_hud(&shortcut) {
        return Err(format!("{HUD_SHORTCUT} already opens the HUD."));
    }
    if shortcut.mods.is_empty() && !is_function_key(shortcut.key) {
        return Err(format!(
            "\"{binding}\" needs a modifier (Option, Shift, Control or Command), or use a function key such as F13."
        ));
    }
    Ok(shortcut)
}

fn is_function_key(key: Code) -> bool {
    let name = format!("{key:?}");
    name.len() > 1 && name.starts_with('F') && name[1..].chars().all(|c| c.is_ascii_digit())
}

/// Registers the talk key from `config` (nothing when disabled).
fn register_talk<R: Runtime>(app: &AppHandle<R>, config: &TalkHotkeyConfig) -> Result<(), String> {
    if !config.enabled {
        return Ok(());
    }
    let shortcut = parse_talk_shortcut(&config.shortcut)?;
    app.global_shortcut().register(shortcut).map_err(|err| {
        format!(
            "could not register {} to talk to Jarvis (another app may use it): {err}",
            config.shortcut
        )
    })
}

/// Swaps the registered talk key from `old` to `new`. On failure the old key is restored, so
/// the caller can refuse the change and keep the saved setting.
pub fn replace_talk<R: Runtime>(
    app: &AppHandle<R>,
    old: &TalkHotkeyConfig,
    new: &TalkHotkeyConfig,
) -> Result<(), String> {
    if new.enabled {
        parse_talk_shortcut(&new.shortcut)?;
    }
    if old.enabled {
        if let Ok(shortcut) = parse_talk_shortcut(&old.shortcut) {
            if let Err(err) = app.global_shortcut().unregister(shortcut) {
                log::warn!("could not unregister {}: {err}", old.shortcut);
            }
        }
    }
    register_talk(app, new).inspect_err(|_| {
        if let Err(err) = register_talk(app, old) {
            log::warn!("{err}");
        }
    })
}

/// How a binding reads in a menu: macOS symbols, or the accelerator text elsewhere.
pub fn display_shortcut(binding: &str, macos: bool) -> String {
    if !macos {
        return binding
            .replace("CmdOrCtrl", "Ctrl")
            .replace("CommandOrControl", "Ctrl");
    }
    binding
        .split('+')
        .map(|token| match token.trim().to_ascii_uppercase().as_str() {
            "ALT" | "OPTION" => "\u{2325}".to_owned(),
            "SHIFT" => "\u{21E7}".to_owned(),
            "CTRL" | "CONTROL" => "\u{2303}".to_owned(),
            "CMD" | "COMMAND" | "SUPER" | "CMDORCTRL" | "COMMANDORCONTROL" | "CMDORCONTROL"
            | "COMMANDORCTRL" => "\u{2318}".to_owned(),
            _ => token.trim().to_owned(),
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::DEFAULT_TALK_SHORTCUT;

    #[test]
    fn the_default_talk_key_is_valid_and_not_the_hud() {
        assert!(parse_talk_shortcut(DEFAULT_TALK_SHORTCUT).is_ok());
        for (_, binding) in TALK_PRESETS {
            assert!(parse_talk_shortcut(binding).is_ok(), "{binding}");
        }
        assert!(TALK_PRESETS
            .iter()
            .any(|(_, b)| *b == DEFAULT_TALK_SHORTCUT));
    }

    #[test]
    fn rejects_the_hud_key_bare_letters_and_garbage() {
        assert!(parse_talk_shortcut("Alt+Space").is_err());
        assert!(parse_talk_shortcut("Option+Space").is_err());
        assert!(parse_talk_shortcut("J").is_err());
        assert!(parse_talk_shortcut("Space").is_err());
        assert!(parse_talk_shortcut("Ctrl+Shift+Nope").is_err());
        assert!(parse_talk_shortcut("").is_err());
        assert!(parse_talk_shortcut("F13").is_ok());
        assert!(parse_talk_shortcut("Ctrl+Alt+J").is_ok());
    }

    #[test]
    fn shows_bindings_the_platform_way() {
        assert_eq!(
            display_shortcut("Alt+Shift+Space", true),
            "\u{2325}\u{21E7}Space"
        );
        assert_eq!(
            display_shortcut("CmdOrCtrl+Shift+Space", true),
            "\u{2318}\u{21E7}Space"
        );
        assert_eq!(
            display_shortcut("CmdOrCtrl+Shift+Space", false),
            "Ctrl+Shift+Space"
        );
        assert_eq!(display_shortcut("F13", true), "F13");
    }
}
