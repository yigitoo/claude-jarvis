//! First-run pairing on this computer.
//!
//! The desktop app never sees the device token. It hands the one-time code from `jarvis pair`
//! to the daemon-served web app via `<daemon>/#pair=<code>`; the web app exchanges it with
//! POST /v1/pair and keeps the token in its own origin storage, exactly like on a phone.

use std::fmt;

use url::Url;

use crate::config::DaemonOrigin;

/// packages/protocol PairRequestSchema: `code` is 6..=32 chars (the daemon issues 8).
const MIN_CODE_LEN: usize = 6;
const MAX_CODE_LEN: usize = 32;
/// Read once and stripped from the URL by apps/jarvis-app/src/lib/pairHash.ts.
const PAIR_FRAGMENT_KEY: &str = "pair=";

#[derive(Debug, PartialEq, Eq)]
pub enum PairCodeError {
    Length(usize),
    Character(char),
}

impl fmt::Display for PairCodeError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Length(len) => write!(
                f,
                "A pairing code has {MIN_CODE_LEN}-{MAX_CODE_LEN} characters; this one has {len}."
            ),
            Self::Character(c) => {
                write!(f, "Pairing codes use only letters and digits, not {c:?}.")
            }
        }
    }
}

impl std::error::Error for PairCodeError {}

/// Uppercases and drops the spaces/dashes people type for readability (the daemon does the same).
pub fn normalize_code(input: &str) -> Result<String, PairCodeError> {
    let code: String = input
        .chars()
        .filter(|c| !c.is_whitespace() && *c != '-')
        .map(|c| c.to_ascii_uppercase())
        .collect();
    if let Some(bad) = code.chars().find(|c| !c.is_ascii_alphanumeric()) {
        return Err(PairCodeError::Character(bad));
    }
    let len = code.chars().count();
    if !(MIN_CODE_LEN..=MAX_CODE_LEN).contains(&len) {
        return Err(PairCodeError::Length(len));
    }
    Ok(code)
}

/// The URL that makes the web app pair itself with `code`.
pub fn pair_url(origin: &DaemonOrigin, code: &str) -> Url {
    let mut url = origin.join("/");
    url.set_fragment(Some(&format!("{PAIR_FRAGMENT_KEY}{code}")));
    url
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::default_origin;

    #[test]
    fn normalizes_human_input() {
        assert_eq!(normalize_code(" abcd-efgh ").as_deref(), Ok("ABCDEFGH"));
        assert_eq!(normalize_code("ab cd ef gh").as_deref(), Ok("ABCDEFGH"));
    }

    #[test]
    fn rejects_bad_codes() {
        assert_eq!(normalize_code("abc"), Err(PairCodeError::Length(3)));
        assert_eq!(
            normalize_code("abcd/efgh"),
            Err(PairCodeError::Character('/'))
        );
        assert_eq!(
            normalize_code("ABCD#EFGH"),
            Err(PairCodeError::Character('#'))
        );
    }

    #[test]
    fn builds_fragment_url() {
        let url = pair_url(&default_origin(), "ABCDEFGH");
        assert_eq!(url.as_str(), "http://127.0.0.1:7777/#pair=ABCDEFGH");
    }
}
