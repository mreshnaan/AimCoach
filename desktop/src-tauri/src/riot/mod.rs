//! Optional exact stats from the local Riot Client (no API key): the player's recent matches, rank and
//! win/loss. Coaching never depends on it.
mod client;
pub mod parse;

use std::collections::HashMap;

use serde::Serialize;

use crate::state::AppState;

/// Matches asked for per sync (newest first).
const HISTORY: usize = 20;
/// Settings key for the last synced player ("Name#TAG"), shown in the app only.
pub const PLAYER_KEY: &str = "riot_player";

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct SyncReport {
    pub player: String,
    pub region: String,
    pub checked: usize,
    pub added: usize,
    /// Rank from the latest ranked match, with division ("Bronze 1").
    pub rank: Option<String>,
}

/// Reads the signed-in player's recent matches, saves new ones and updates the coach's match stats.
pub fn sync(app: &AppState) -> anyhow::Result<SyncReport> {
    let local = client::Local::open()?;
    let session = client::session(&local)?;
    let remote = client::Remote::new(&session)?;
    let history = remote.pd(&format!("/match-history/v1/history/{}?startIndex=0&endIndex={HISTORY}", session.puuid))?;
    let ids: Vec<String> = history["History"].as_array().into_iter().flatten()
        .filter_map(|h| h["MatchID"].as_str().map(str::to_string)).collect();
    let new: Vec<&String> = { let store = app.store(); ids.iter().filter(|id| !store.riot_matches().has(id).unwrap_or(false)).collect() };
    if !new.is_empty() {
        let agents = agent_names(&remote)?;
        for id in &new {
            let details = remote.pd(&format!("/match-details/v1/matches/{id}"))?;
            if let Some((m, timeline)) = parse::parse_match(&details, &session.puuid, &agents) {
                app.store().riot_matches().upsert(&m, &timeline.to_string())?;
            }
        }
    }
    let store = app.store();
    let recent = store.riot_matches().list(parse::RECENT)?;
    let stats = parse::coach_stats(&recent, store.load_state()?.val);
    store.settings().set_json(store::MATCH_STATS, &stats)?;
    store.settings().set(PLAYER_KEY, &session.name)?;
    let rank = recent.iter().find(|m| m.mode == "competitive").and_then(|m| parse::tier_name(m.tier));
    Ok(SyncReport { player: session.name, region: session.region, checked: ids.len(), added: new.len(), rank })
}

fn agent_names(remote: &client::Remote) -> anyhow::Result<HashMap<String, String>> {
    let agents = remote.public("/v1/agents?isPlayableCharacter=true")?;
    Ok(agents["data"].as_array().into_iter().flatten()
        .filter_map(|a| Some((a["uuid"].as_str()?.to_lowercase(), a["displayName"].as_str()?.to_string())))
        .collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Live check against a running, signed-in Riot Client. Saves nothing; prints no tokens or names.
    /// Run with: cargo test -p aimcoach-desktop live_riot_client -- --ignored --nocapture
    #[test]
    #[ignore]
    fn live_riot_client() {
        let local = client::Local::open().unwrap();
        let session = client::session(&local).unwrap();
        let remote = client::Remote::new(&session).unwrap();
        let history = remote.pd(&format!("/match-history/v1/history/{}?startIndex=0&endIndex=3", session.puuid)).unwrap();
        let ids: Vec<&str> = history["History"].as_array().unwrap().iter().filter_map(|h| h["MatchID"].as_str()).collect();
        println!("region {}, {} recent matches", session.region, ids.len());
        if let Some(id) = ids.first() {
            let details = remote.pd(&format!("/match-details/v1/matches/{id}")).unwrap();
            let (m, timeline) = parse::parse_match(&details, &session.puuid, &agent_names(&remote).unwrap()).unwrap();
            println!("latest: {} {} {} won={} {}/{}/{} rounds={} adr={} hits h/b/l={}/{}/{} tier={:?} fights={}",
                     m.mode, m.map, m.agent, m.won, m.kills, m.deaths, m.assists, m.rounds,
                     m.damage / m.rounds.max(1), m.headshots, m.bodyshots, m.legshots, parse::tier_name(m.tier),
                     timeline["fights"].as_array().map_or(0, |f| f.len()));
        }
    }
}
