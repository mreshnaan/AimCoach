//! The local Riot Client session (lockfile + its HTTPS API on 127.0.0.1) and Riot's match servers.
//! Login tokens live only in memory for one sync: never printed, logged or saved.
use std::path::PathBuf;
use std::sync::Arc;
use std::time::Duration;

use anyhow::{anyhow, bail, Context, Result};
use base64::engine::general_purpose::STANDARD as B64;
use base64::Engine;
use serde_json::Value;

const SHARDS: [(&str, &str); 7] = [("ap", "ap"), ("eu", "eu"), ("na", "na"), ("latam", "na"), ("br", "na"), ("kr", "kr"), ("pbe", "pbe")];
const PLATFORM: &str = r#"{"platformType":"PC","platformOS":"Windows","platformOSVersion":"10.0.19042.1.256.64bit","platformChipset":"Unknown"}"#;

#[derive(PartialEq, Debug)]
pub struct Lockfile {
    pub port: u16,
    pub password: String,
}

/// "Riot Client:<pid>:<port>:<password>:https"
pub fn parse_lockfile(text: &str) -> Option<Lockfile> {
    let parts: Vec<&str> = text.trim().split(':').collect();
    Some(Lockfile { port: parts.get(2)?.parse().ok()?, password: parts.get(3)?.to_string() })
}

fn lockfile_path() -> PathBuf {
    let local = std::env::var_os("LOCALAPPDATA").map(PathBuf::from).unwrap_or_default();
    local.join("Riot Games").join("Riot Client").join("Config").join("lockfile")
}

/// Server clusters (what some clients report, e.g. "sg2") -> shard, by the cluster's city prefix.
const CLUSTERS: [(&str, &str); 4] = [
    ("ap", "sg mum syd tok hk bkk jkt mnl twn"),
    ("kr", "seo"),
    ("eu", "fra lon ist mad par sto war bah tlv mrs mos cpt"),
    ("na", "us dal chi atl ord lax mia nyc ash sao scl mex bog lim"),
];

/// Region or server cluster from the game's launch arguments ("-ares-deployment=eu", "sg2") -> shard.
pub fn shard_of(region: &str) -> String {
    let region = region.to_lowercase();
    if let Some((_, s)) = SHARDS.iter().find(|(r, _)| *r == region) {
        return s.to_string();
    }
    let city = region.trim_end_matches(|c: char| c.is_ascii_digit() || c == '-');
    CLUSTERS.iter()
        .find(|(_, cities)| cities.split(' ').any(|c| city == c || city.starts_with(c)))
        .map_or(region.clone(), |(s, _)| s.to_string())
}

/// The Riot Client's own HTTPS API. It uses a self-signed certificate, accepted only for 127.0.0.1.
pub struct Local {
    agent: ureq::Agent,
    port: u16,
    auth: String,
}

impl Local {
    pub fn open() -> Result<Local> {
        let text = std::fs::read_to_string(lockfile_path())
            .map_err(|_| anyhow!("The Riot Client isn't running. Open it and sign in, then sync again."))?;
        let lock = parse_lockfile(&text).context("couldn't read the Riot Client lockfile")?;
        let tls = native_tls::TlsConnector::builder().danger_accept_invalid_certs(true).build()?;
        let agent = ureq::AgentBuilder::new().tls_connector(Arc::new(tls)).timeout(Duration::from_secs(10)).build();
        Ok(Local { agent, port: lock.port, auth: format!("Basic {}", B64.encode(format!("riot:{}", lock.password))) })
    }

    /// JSON from a local endpoint, or None when it answers with an error status.
    pub fn get(&self, path: &str) -> Result<Option<Value>> {
        match self.agent.get(&format!("https://127.0.0.1:{}{path}", self.port)).set("Authorization", &self.auth).call() {
            Ok(r) => Ok(Some(r.into_json()?)),
            Err(ureq::Error::Status(..)) => Ok(None),
            Err(e) => Err(anyhow!("couldn't reach the Riot Client: {e}")),
        }
    }
}

/// The signed-in player and the tokens for one sync.
pub struct Session {
    pub name: String,
    pub puuid: String,
    pub region: String,
    access_token: String,
    entitlement: String,
}

pub fn session(local: &Local) -> Result<Session> {
    let chat = local.get("/chat/v1/session")?.filter(|s| s["puuid"].is_string())
        .ok_or_else(|| anyhow!("The Riot Client is open but no one is signed in."))?;
    let ent = local.get("/entitlements/v1/token")?.ok_or_else(|| anyhow!("couldn't read the Riot Client session"))?;
    let region = local.get("/product-session/v1/external-sessions")?
        .and_then(|ext| ext.as_object().and_then(|o| o.values().find_map(|s| {
            s["launchConfiguration"]["arguments"].as_array()?.iter()
                .find_map(|a| a.as_str()?.strip_prefix("-ares-deployment=").map(str::to_string))
        })))
        .or_else(|| local.get("/riotclient/region-locale").ok().flatten()?["region"].as_str().map(str::to_lowercase))
        .unwrap_or_else(|| "ap".into());
    let text = |v: &Value| v.as_str().unwrap_or_default().to_string();
    Ok(Session {
        name: format!("{}#{}", text(&chat["game_name"]), text(&chat["game_tag"])),
        puuid: text(&chat["puuid"]),
        region,
        access_token: text(&ent["accessToken"]),
        entitlement: text(&ent["token"]),
    })
}

/// Riot's match servers for the player's shard, plus valorant-api.com for names.
pub struct Remote {
    agent: ureq::Agent,
    shard: String,
    headers: Vec<(&'static str, String)>,
}

impl Remote {
    pub fn new(s: &Session) -> Result<Remote> {
        let agent = ureq::AgentBuilder::new().timeout(Duration::from_secs(20)).build();
        let version = get_json(&agent, "https://valorant-api.com/v1/version", &[])?;
        let client_version = version["data"]["riotClientVersion"].as_str().context("no Valorant client version")?.to_string();
        let headers = vec![
            ("Authorization", format!("Bearer {}", s.access_token)),
            ("X-Riot-Entitlements-JWT", s.entitlement.clone()),
            ("X-Riot-ClientVersion", client_version),
            ("X-Riot-ClientPlatform", B64.encode(PLATFORM)),
        ];
        Ok(Remote { agent, shard: shard_of(&s.region), headers })
    }

    /// GET from the player's shard, e.g. "/match-history/v1/history/<puuid>".
    pub fn pd(&self, path: &str) -> Result<Value> {
        get_json(&self.agent, &format!("https://pd.{}.a.pvp.net{path}", self.shard), &self.headers)
    }

    /// GET a public valorant-api.com resource (no Riot tokens are sent there).
    pub fn public(&self, path: &str) -> Result<Value> {
        get_json(&self.agent, &format!("https://valorant-api.com{path}"), &[])
    }
}

fn get_json(agent: &ureq::Agent, url: &str, headers: &[(&str, String)]) -> Result<Value> {
    let mut req = agent.get(url);
    for (k, v) in headers {
        req = req.set(k, v);
    }
    let host = url.split('/').nth(2).unwrap_or(url);
    match req.call() {
        Ok(r) => Ok(r.into_json()?),
        Err(ureq::Error::Status(429, _)) => bail!("Riot is rate limiting requests; try again in a few minutes"),
        Err(ureq::Error::Status(code, _)) => bail!("{code} from {host}"),
        Err(e) => bail!("couldn't reach {host}: {e}"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_the_lockfile() {
        let lock = parse_lockfile("Riot Client:1234:56789:s3cr3t:https\r\n").unwrap();
        assert_eq!(lock, Lockfile { port: 56789, password: "s3cr3t".into() });
        assert!(parse_lockfile("broken").is_none());
    }

    #[test]
    fn maps_regions_to_shards() {
        assert_eq!(shard_of("LATAM"), "na");
        assert_eq!(shard_of("eu"), "eu");
        assert_eq!(shard_of("xx"), "xx");
        assert_eq!(shard_of("sg2"), "ap");
        assert_eq!(shard_of("SG2"), "ap");
        assert_eq!(shard_of("fra1"), "eu");
        assert_eq!(shard_of("usw2"), "na");
        assert_eq!(shard_of("seo1"), "kr");
    }
}
