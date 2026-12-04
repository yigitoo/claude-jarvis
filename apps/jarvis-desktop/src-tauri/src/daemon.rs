//! Reachability probe for the Jarvis daemon (`GET /v1/health`, the only unauthenticated read).

use std::time::Duration;

use serde::{Deserialize, Serialize};
use ureq::{
    tls::{TlsConfig, TlsProvider},
    Agent,
};

use crate::config::DaemonOrigin;

/// packages/protocol `routes.health` and `PROTOCOL_VERSION`.
const HEALTH_PATH: &str = "/v1/health";
const SUPPORTED_PROTOCOL: u32 = 1;
const PROBE_TIMEOUT: Duration = Duration::from_secs(2);

/// Sent to the onboarding page; field names are camelCase on the wire.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DaemonStatus {
    pub url: String,
    pub reachable: bool,
    pub computer_name: Option<String>,
    pub version: Option<String>,
    /// Human-readable reason when not reachable.
    pub detail: Option<String>,
}

/// The subset of the protocol's Health object the desktop shell needs.
#[derive(Deserialize)]
struct HealthProbe {
    ok: bool,
    name: String,
    version: String,
    protocol: u32,
}

pub fn probe(origin: &DaemonOrigin) -> DaemonStatus {
    match fetch_health(origin) {
        Ok(health) => DaemonStatus {
            url: origin.as_str(),
            reachable: true,
            computer_name: Some(health.name),
            version: Some(health.version),
            detail: None,
        },
        Err(detail) => DaemonStatus {
            url: origin.as_str(),
            reachable: false,
            computer_name: None,
            version: None,
            detail: Some(detail),
        },
    }
}

fn fetch_health(origin: &DaemonOrigin) -> Result<HealthProbe, String> {
    // Platform TLS (Security.framework / SChannel / OpenSSL) for https daemons behind tailscale serve.
    let tls = TlsConfig::builder()
        .provider(TlsProvider::NativeTls)
        .build();
    let agent: Agent = Agent::config_builder()
        .timeout_global(Some(PROBE_TIMEOUT))
        .tls_config(tls)
        .build()
        .into();
    let mut response = agent
        .get(origin.join(HEALTH_PATH).as_str())
        .call()
        .map_err(|err| describe_transport_error(&err))?;
    let body = response
        .body_mut()
        .read_to_string()
        .map_err(|err| format!("unreadable response: {err}"))?;
    let health: HealthProbe = serde_json::from_str(&body)
        .map_err(|_| "something answered, but it is not a Jarvis daemon".to_owned())?;
    if !health.ok {
        return Err("the daemon reported it is not healthy".into());
    }
    if health.protocol != SUPPORTED_PROTOCOL {
        return Err(format!(
            "daemon speaks protocol v{}, this app speaks v{SUPPORTED_PROTOCOL}; update one of them",
            health.protocol
        ));
    }
    Ok(health)
}

fn describe_transport_error(err: &ureq::Error) -> String {
    match err {
        ureq::Error::StatusCode(code) => format!("unexpected HTTP {code} from {HEALTH_PATH}"),
        ureq::Error::Timeout(_) => format!("no answer within {} s", PROBE_TIMEOUT.as_secs()),
        ureq::Error::Io(io) if io.kind() == std::io::ErrorKind::ConnectionRefused => {
            "not running".into()
        }
        other => other.to_string(),
    }
}
