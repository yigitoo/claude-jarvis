//! Voice mode as the pill window shows it, and who may turn it off.
//!
//! Any bridge window may start or change voice mode; it then owns it. "off" is honoured only
//! from the owner or from the pill itself (a click on it), so the HUD's mic ending can't hide
//! a pill the main window is still using.

use serde::{Deserialize, Serialize};

/// Mirrors `VoiceState` in ui/src/bridge-types.ts.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum VoiceState {
    #[default]
    Off,
    Listening,
    Speaking,
    Thinking,
    Replying,
    Transcribing,
    Done,
    Failed,
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct VoiceStatus {
    pub state: VoiceState,
    /// Label of the window that set the current state (None while off).
    pub owner: Option<String>,
}

/// The status after `from` asks for `requested`, or None if nothing changes.
pub fn transition(
    current: &VoiceStatus,
    from: &str,
    pill_label: &str,
    requested: VoiceState,
) -> Option<VoiceStatus> {
    let next = match requested {
        VoiceState::Off => {
            let may_stop = from == pill_label || current.owner.as_deref() == Some(from);
            if !may_stop {
                return None;
            }
            VoiceStatus::default()
        }
        state => VoiceStatus {
            state,
            owner: Some(from.to_owned()),
        },
    };
    (next != *current).then_some(next)
}

#[cfg(test)]
mod tests {
    use super::*;

    const PILL: &str = "voice";

    fn owned(state: VoiceState, owner: &str) -> VoiceStatus {
        VoiceStatus {
            state,
            owner: Some(owner.to_owned()),
        }
    }

    #[test]
    fn a_window_starts_and_ends_voice_mode() {
        let on = transition(&VoiceStatus::default(), "main", PILL, VoiceState::Listening);
        assert_eq!(on, Some(owned(VoiceState::Listening, "main")));
        let on = on.unwrap_or_default();
        assert_eq!(
            transition(&on, "main", PILL, VoiceState::Off),
            Some(VoiceStatus::default())
        );
    }

    #[test]
    fn another_window_cannot_turn_it_off_but_the_pill_can() {
        let thinking = owned(VoiceState::Thinking, "main");
        assert_eq!(transition(&thinking, "hud", PILL, VoiceState::Off), None);
        assert_eq!(
            transition(&thinking, PILL, PILL, VoiceState::Off),
            Some(VoiceStatus::default())
        );
    }

    #[test]
    fn the_latest_window_to_use_the_mic_owns_it() {
        let thinking = owned(VoiceState::Thinking, "main");
        assert_eq!(
            transition(&thinking, "hud", PILL, VoiceState::Listening),
            Some(owned(VoiceState::Listening, "hud"))
        );
    }

    #[test]
    fn repeats_change_nothing() {
        let listening = owned(VoiceState::Listening, "main");
        assert_eq!(
            transition(&listening, "main", PILL, VoiceState::Listening),
            None
        );
        assert_eq!(
            transition(&VoiceStatus::default(), PILL, PILL, VoiceState::Off),
            None
        );
    }

    #[test]
    fn states_use_the_bridge_spelling() {
        let parsed: Result<VoiceState, _> = serde_json::from_str("\"replying\"");
        assert_eq!(parsed.ok(), Some(VoiceState::Replying));
        let added: Result<Vec<VoiceState>, _> =
            serde_json::from_str("[\"transcribing\", \"done\", \"failed\"]");
        assert_eq!(
            added.ok(),
            Some(vec![
                VoiceState::Transcribing,
                VoiceState::Done,
                VoiceState::Failed
            ])
        );
        assert!(serde_json::from_str::<VoiceState>("\"shouting\"").is_err());
    }
}
