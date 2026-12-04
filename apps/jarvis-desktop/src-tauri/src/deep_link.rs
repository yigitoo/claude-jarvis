//! `jarvis://` links, e.g. printed by `jarvis pair` or opened from another app.
//!
//!   jarvis://open              -> show the main window
//!   jarvis://command           -> show the main window and open the command bar
//!   jarvis://pair/ABCD2345     -> pair this computer (also jarvis://pair?code=ABCD2345)

use url::Url;

use crate::pairing::{normalize_code, PairCodeError};

pub const SCHEME: &str = "jarvis";

#[derive(Debug, PartialEq, Eq)]
pub enum DeepLink {
    Open,
    Command,
    Pair(String),
}

#[derive(Debug, PartialEq, Eq)]
pub enum DeepLinkError {
    WrongScheme,
    UnknownTarget(String),
    MissingCode,
    BadCode(PairCodeError),
}

pub fn parse(url: &Url) -> Result<DeepLink, DeepLinkError> {
    if url.scheme() != SCHEME {
        return Err(DeepLinkError::WrongScheme);
    }
    // `jarvis://pair/CODE` parses with host "pair"; some launchers pass `jarvis:pair/CODE`.
    let mut segments: Vec<&str> = url.host_str().into_iter().collect();
    segments.extend(url.path().split('/').filter(|s| !s.is_empty()));
    let target = segments.first().copied().unwrap_or("open");
    match target {
        "open" => Ok(DeepLink::Open),
        "command" => Ok(DeepLink::Command),
        "pair" => {
            let from_query = url
                .query_pairs()
                .find(|(k, _)| k == "code")
                .map(|(_, v)| v.into_owned());
            let raw = segments
                .get(1)
                .map(|s| (*s).to_owned())
                .or(from_query)
                .ok_or(DeepLinkError::MissingCode)?;
            normalize_code(&raw)
                .map(DeepLink::Pair)
                .map_err(DeepLinkError::BadCode)
        }
        other => Err(DeepLinkError::UnknownTarget(other.to_owned())),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn link(s: &str) -> Result<DeepLink, DeepLinkError> {
        parse(&Url::parse(s).map_err(|_| DeepLinkError::WrongScheme)?)
    }

    #[test]
    fn parses_known_targets() {
        assert_eq!(link("jarvis://open"), Ok(DeepLink::Open));
        assert_eq!(link("jarvis://command"), Ok(DeepLink::Command));
        assert_eq!(
            link("jarvis://pair/abcd2345"),
            Ok(DeepLink::Pair("ABCD2345".into()))
        );
        assert_eq!(
            link("jarvis://pair?code=ABCD-2345"),
            Ok(DeepLink::Pair("ABCD2345".into()))
        );
    }

    #[test]
    fn rejects_unknown_and_invalid() {
        assert_eq!(
            link("https://pair/ABCD2345"),
            Err(DeepLinkError::WrongScheme)
        );
        assert_eq!(link("jarvis://pair"), Err(DeepLinkError::MissingCode));
        assert!(matches!(
            link("jarvis://pair/AB"),
            Err(DeepLinkError::BadCode(_))
        ));
        assert_eq!(
            link("jarvis://rm-rf"),
            Err(DeepLinkError::UnknownTarget("rm-rf".into()))
        );
    }
}
