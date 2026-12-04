//! Talk to Jarvis from anywhere: the global hold-to-talk hotkey and the tray item.
//!
//! The key only drives the pill window. A press shows the pill ("listening") at once and tells
//! the pill page to record (bridge event `talk`, action "start"); a release tells it to stop.
//! The pill page then transcribes with the web app's own speech engine and hands the text to the
//! main window (`desktop_submit_voice_command` -> bridge event `voice-command`), which runs it
//! like any spoken request: a voice task, the thinking pill, the spoken reply, done.

use std::{thread, time::Duration};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, Runtime};

use crate::{
    bridge::{self, BridgeEvent},
    config::TalkHotkeyConfig,
    shortcuts,
    state::AppState,
    tray,
    voice::VoiceState,
    windows::{main_window, voice_pill, BRIDGE_WINDOWS},
};

/// How the talk key behaves.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum TalkMode {
    /// Hold to talk, release to send (Hex, walkie-talkie).
    #[default]
    Hold,
    /// Press to start, press again to send.
    Toggle,
}

/// A key edge as the global shortcut plugin reports it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum KeyEdge {
    Pressed,
    Released,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TalkCommand {
    Start,
    Stop,
}

/// The talk key's state machine. Pure, so the edge cases are unit-tested: key repeat (the OS
/// may resend "pressed" while the key is held), a release without a press (the key was held
/// when the shortcut was registered), and a turn that ended elsewhere (the pill was clicked).
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct TalkKey {
    key_down: bool,
    talking: bool,
    /// Counts started turns, so a late check can tell whether a newer turn began.
    turn: u32,
}

/// After "stop", the pill page reports "transcribing" (or "off", "failed") right away. If it is
/// still "listening" this much later, the page never got the key (still loading, or a web app
/// from before the talk key): the pill is hidden rather than left listening.
const STOP_GRACE: Duration = Duration::from_secs(3);

impl TalkKey {
    pub fn turn(self) -> u32 {
        self.turn
    }

    pub fn is_talking(self) -> bool {
        self.talking
    }

    /// The command for one key edge, if any.
    pub fn on_key(&mut self, mode: TalkMode, edge: KeyEdge) -> Option<TalkCommand> {
        match (edge, self.key_down) {
            // Auto-repeat or a duplicate press: the key is already down.
            (KeyEdge::Pressed, true) => None,
            (KeyEdge::Pressed, false) => {
                self.key_down = true;
                match (mode, self.talking) {
                    (TalkMode::Toggle, true) => self.stop(),
                    (_, false) => self.start(),
                    // Hold mode, already talking (from the tray item): a hold takes it over.
                    (TalkMode::Hold, true) => None,
                }
            }
            // A release we never saw pressed.
            (KeyEdge::Released, false) => None,
            (KeyEdge::Released, true) => {
                self.key_down = false;
                match mode {
                    TalkMode::Hold if self.talking => self.stop(),
                    _ => None,
                }
            }
        }
    }

    /// The tray item / menu: always a toggle, whatever the key mode.
    pub fn toggle(&mut self) -> TalkCommand {
        if self.talking {
            self.talking = false;
            TalkCommand::Stop
        } else {
            self.talking = true;
            self.turn = self.turn.wrapping_add(1);
            TalkCommand::Start
        }
    }

    /// The turn ended without the key (pill clicked, recording failed, text handed off): the
    /// next press starts a new one, and a later release sends nothing.
    pub fn ended(&mut self) {
        self.talking = false;
    }

    fn start(&mut self) -> Option<TalkCommand> {
        self.talking = true;
        self.turn = self.turn.wrapping_add(1);
        Some(TalkCommand::Start)
    }

    fn stop(&mut self) -> Option<TalkCommand> {
        self.talking = false;
        Some(TalkCommand::Stop)
    }
}

/// Bridge event detail for the pill page: what the key just asked for.
pub fn action_name(command: TalkCommand) -> &'static str {
    match command {
        TalkCommand::Start => "start",
        TalkCommand::Stop => "stop",
    }
}

/// Changes the talk key setting: re-registers the shortcut, then saves desktop.json and updates
/// the tray. A binding that is invalid or taken by another app is refused and nothing changes.
pub fn update_settings<R: Runtime>(
    app: &AppHandle<R>,
    change: impl FnOnce(&mut TalkHotkeyConfig),
) -> Result<TalkHotkeyConfig, String> {
    let state = app.state::<AppState>();
    let old = state.config().talk_hotkey;
    let mut new = old.clone();
    change(&mut new);
    new.shortcut = new.shortcut.trim().to_owned();
    if new != old {
        shortcuts::replace_talk(app, &old, &new)?;
        state
            .update_config(|c| c.talk_hotkey = new.clone())
            .map_err(|err| err.to_string())?;
        // A key that changed mid-turn would never send its release.
        state.talk_key(TalkKey::ended);
    }
    tray::set_talk_hotkey(app, &new);
    Ok(new)
}

/// A global shortcut edge for the talk key.
pub fn on_key<R: Runtime>(app: &AppHandle<R>, edge: KeyEdge) {
    let state = app.state::<AppState>();
    let mode = state.config().talk_hotkey.mode;
    if let Some(command) = state.talk_key(|key| key.on_key(mode, edge)) {
        run(app, command);
    }
}

/// Tray / menu "Talk to Jarvis".
pub fn toggle<R: Runtime>(app: &AppHandle<R>) {
    let command = app.state::<AppState>().talk_key(TalkKey::toggle);
    run(app, command);
}

fn run<R: Runtime>(app: &AppHandle<R>, command: TalkCommand) {
    match command {
        TalkCommand::Start => start(app),
        TalkCommand::Stop => {
            bridge::dispatch(
                app,
                &[voice_pill::LABEL],
                BridgeEvent::Talk {
                    action: action_name(command),
                },
            );
            hide_if_unanswered(app);
        }
    }
}

fn hide_if_unanswered<R: Runtime>(app: &AppHandle<R>) {
    let turn = app.state::<AppState>().talk_key(|key| key.turn());
    let handle = app.clone();
    let spawned = thread::Builder::new()
        .name("talk-stop-grace".into())
        .spawn(move || {
            thread::sleep(STOP_GRACE);
            let app = handle.clone();
            let checked = handle.run_on_main_thread(move || {
                let state = app.state::<AppState>();
                let same_turn = state.talk_key(|key| key.turn() == turn && !key.is_talking());
                let stuck = state.voice_state() == VoiceState::Listening
                    && state.voice_owner().as_deref() == Some(voice_pill::LABEL);
                if !(same_turn && stuck) {
                    return;
                }
                log::warn!("the voice pill page did not answer the talk key; hiding it");
                if let Some(next) = state.request_voice_state(voice_pill::LABEL, VoiceState::Off) {
                    voice_pill::apply(&app, next);
                    bridge::dispatch(
                        &app,
                        BRIDGE_WINDOWS,
                        BridgeEvent::VoiceState { state: next },
                    );
                }
            });
            if let Err(err) = checked {
                log::warn!("talk stop check failed: {err}");
            }
        });
    if let Err(err) = spawned {
        log::warn!("could not start the talk stop check: {err}");
    }
}

/// Shows the pill (listening) before any page work, so the press feels instant, then asks the
/// pill page to record. Without a daemon there is nothing to talk to: the main window
/// (onboarding) comes forward instead, like the HUD shortcut.
fn start<R: Runtime>(app: &AppHandle<R>) {
    let state = app.state::<AppState>();
    if !state.is_daemon_reachable() || !voice_pill::is_ready(app) {
        state.talk_key(TalkKey::ended);
        main_window::show(app);
        return;
    }
    // A reply still playing in another window stops: talking over Jarvis interrupts it.
    if let Some(owner) = state.voice_owner().filter(|o| o != voice_pill::LABEL) {
        bridge::dispatch(
            app,
            &[owner.as_str()],
            BridgeEvent::VoiceState {
                state: VoiceState::Off,
            },
        );
    }
    if let Some(next) = state.request_voice_state(voice_pill::LABEL, VoiceState::Listening) {
        voice_pill::apply(app, next);
        bridge::dispatch(app, BRIDGE_WINDOWS, BridgeEvent::VoiceState { state: next });
    }
    bridge::dispatch(
        app,
        &[voice_pill::LABEL],
        BridgeEvent::Talk {
            action: action_name(TalkCommand::Start),
        },
    );
}

#[cfg(test)]
mod tests {
    use super::*;

    use KeyEdge::{Pressed, Released};
    use TalkCommand::{Start, Stop};

    fn run(mode: TalkMode, edges: &[KeyEdge]) -> Vec<Option<TalkCommand>> {
        let mut key = TalkKey::default();
        edges.iter().map(|e| key.on_key(mode, *e)).collect()
    }

    #[test]
    fn hold_starts_on_press_and_stops_on_release() {
        assert_eq!(
            run(TalkMode::Hold, &[Pressed, Released]),
            vec![Some(Start), Some(Stop)]
        );
    }

    #[test]
    fn hold_ignores_key_repeat() {
        assert_eq!(
            run(TalkMode::Hold, &[Pressed, Pressed, Pressed, Released]),
            vec![Some(Start), None, None, Some(Stop)]
        );
    }

    #[test]
    fn a_release_without_a_press_does_nothing() {
        assert_eq!(run(TalkMode::Hold, &[Released]), vec![None]);
        assert_eq!(run(TalkMode::Toggle, &[Released]), vec![None]);
        assert_eq!(
            run(TalkMode::Hold, &[Released, Pressed, Released, Released]),
            vec![None, Some(Start), Some(Stop), None]
        );
    }

    #[test]
    fn toggle_starts_and_stops_on_presses_only() {
        assert_eq!(
            run(TalkMode::Toggle, &[Pressed, Released, Pressed, Released]),
            vec![Some(Start), None, Some(Stop), None]
        );
    }

    #[test]
    fn toggle_ignores_key_repeat() {
        assert_eq!(
            run(
                TalkMode::Toggle,
                &[Pressed, Pressed, Released, Pressed, Pressed]
            ),
            vec![Some(Start), None, None, Some(Stop), None]
        );
    }

    #[test]
    fn a_turn_ended_elsewhere_is_not_stopped_again() {
        let mut key = TalkKey::default();
        assert_eq!(key.on_key(TalkMode::Hold, Pressed), Some(Start));
        key.ended(); // the pill was clicked while the key is still held
        assert_eq!(key.on_key(TalkMode::Hold, Released), None);
        assert_eq!(key.on_key(TalkMode::Hold, Pressed), Some(Start));

        let mut key = TalkKey::default();
        assert_eq!(key.on_key(TalkMode::Toggle, Pressed), Some(Start));
        assert_eq!(key.on_key(TalkMode::Toggle, Released), None);
        key.ended();
        assert_eq!(key.on_key(TalkMode::Toggle, Pressed), Some(Start));
    }

    #[test]
    fn the_tray_item_toggles_and_a_hold_can_finish_it() {
        let mut key = TalkKey::default();
        assert_eq!(key.toggle(), Start);
        assert!(key.is_talking());
        assert_eq!(key.toggle(), Stop);
        assert!(!key.is_talking());

        // Started from the tray, then the key is held and released: the release sends it.
        assert_eq!(key.toggle(), Start);
        assert_eq!(key.on_key(TalkMode::Hold, Pressed), None);
        assert_eq!(key.on_key(TalkMode::Hold, Released), Some(Stop));
    }

    #[test]
    fn every_start_is_a_new_turn() {
        let mut key = TalkKey::default();
        key.on_key(TalkMode::Hold, Pressed);
        key.on_key(TalkMode::Hold, Pressed); // repeat: same turn
        assert_eq!(key.turn(), 1);
        key.on_key(TalkMode::Hold, Released);
        assert_eq!(key.turn(), 1);
        key.toggle();
        assert_eq!(key.turn(), 2);
        key.ended();
        key.on_key(TalkMode::Hold, Pressed);
        assert_eq!(key.turn(), 3);
    }

    #[test]
    fn modes_use_lowercase_names() {
        assert_eq!(
            serde_json::to_string(&TalkMode::Toggle).ok().as_deref(),
            Some("\"toggle\"")
        );
        let parsed: Result<TalkMode, _> = serde_json::from_str("\"hold\"");
        assert_eq!(parsed.ok(), Some(TalkMode::Hold));
    }
}
