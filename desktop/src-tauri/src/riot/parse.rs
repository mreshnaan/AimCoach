//! Pure parsing of Riot match details into the player's own numbers, and summaries for the coach.
use std::collections::HashMap;

use coach::data::RANKS;
use coach::model::MatchStats;
use serde_json::{json, Value};
use store::RiotMatch;

/// Matches the coach's stats are worked out from.
pub const RECENT: usize = 20;

/// Base rank name for a competitive tier (3..=27), as the coach uses it: "Bronze".
pub fn rank_of(tier: u32) -> Option<&'static str> {
    match tier {
        3..=26 => Some(RANKS[(tier as usize - 3) / 3].1),
        27.. => Some(RANKS[8].1),
        _ => None,
    }
}

/// Full tier name with its division: "Bronze 1".
pub fn tier_name(tier: u32) -> Option<String> {
    let rank = rank_of(tier)?;
    Some(if tier >= 27 { rank.to_string() } else { format!("{rank} {}", (tier - 3) % 3 + 1) })
}

fn n(v: &Value) -> u32 {
    v.as_u64().unwrap_or(0) as u32
}

/// The player's match from a match-details response, plus their fight timeline (kills and deaths).
pub fn parse_match(m: &Value, puuid: &str, agents: &HashMap<String, String>) -> Option<(RiotMatch, Value)> {
    let players = m["players"].as_array()?;
    let me = players.iter().find(|p| p["subject"] == puuid)?;
    let agent_of = |subject: &str| -> String {
        let id = players.iter().find(|p| p["subject"] == subject).and_then(|p| p["characterId"].as_str()).unwrap_or("");
        agents.get(&id.to_lowercase()).cloned().unwrap_or_else(|| "?".into())
    };
    let rounds = m["roundResults"].as_array().cloned().unwrap_or_default();
    let (mut head, mut body, mut legs, mut damage) = (0, 0, 0, 0);
    let mut fights = Vec::new();
    for r in &rounds {
        for ps in r["playerStats"].as_array().into_iter().flatten() {
            if ps["subject"] == puuid {
                for d in ps["damage"].as_array().into_iter().flatten() {
                    head += n(&d["headshots"]);
                    body += n(&d["bodyshots"]);
                    legs += n(&d["legshots"]);
                    damage += n(&d["damage"]);
                }
            }
            for k in ps["kills"].as_array().into_iter().flatten() {
                let (killer, victim) = (k["killer"].as_str().unwrap_or(""), k["victim"].as_str().unwrap_or(""));
                if killer != puuid && victim != puuid {
                    continue;
                }
                let kill = killer == puuid;
                fights.push(json!({
                    "round": n(&r["roundNum"]) + 1, "gameMs": k["timeSinceGameStartMillis"], "roundMs": k["timeSinceRoundStartMillis"],
                    "result": if kill { "kill" } else { "death" }, "vsAgent": agent_of(if kill { victim } else { killer }),
                    "weapon": k["finishingDamage"]["damageItem"],
                }));
            }
        }
    }
    fights.sort_by_key(|f| f["gameMs"].as_i64().unwrap_or(0));
    let info = &m["matchInfo"];
    let team = me["teamId"].as_str().unwrap_or("");
    let won = m["teams"].as_array().into_iter().flatten().any(|t| t["teamId"] == team && t["won"] == true);
    let stats = &me["stats"];
    let found = RiotMatch {
        match_id: info["matchId"].as_str().unwrap_or_default().to_string(),
        started_ms: info["gameStartMillis"].as_i64().unwrap_or(0),
        mode: info["queueID"].as_str().filter(|q| !q.is_empty()).unwrap_or("custom").to_string(),
        map: info["mapId"].as_str().unwrap_or("").rsplit('/').next().unwrap_or("").to_string(),
        agent: agent_of(puuid),
        won,
        kills: n(&stats["kills"]),
        deaths: n(&stats["deaths"]),
        assists: n(&stats["assists"]),
        rounds: rounds.len() as u32,
        damage,
        headshots: head,
        bodyshots: body,
        legshots: legs,
        tier: n(&me["competitiveTier"]),
    };
    Some((found, json!({ "fights": fights })))
}

/// Headshot %, ADR and K/D over the recent matches, and the rank from the latest ranked one.
/// DPI and sensitivity are left as the player typed them.
pub fn coach_stats(recent: &[RiotMatch], mut stats: MatchStats) -> MatchStats {
    let recent = &recent[..recent.len().min(RECENT)];
    let sum = |f: fn(&RiotMatch) -> u32| recent.iter().map(f).sum::<u32>() as f64;
    let round1 = |x: f64| (x * 10.0).round() / 10.0;
    let hits = sum(|m| m.headshots) + sum(|m| m.bodyshots) + sum(|m| m.legshots);
    if hits > 0.0 {
        stats.hs = Some(round1(sum(|m| m.headshots) / hits * 100.0));
    }
    if sum(|m| m.rounds) > 0.0 {
        stats.adr = Some(round1(sum(|m| m.damage) / sum(|m| m.rounds)));
    }
    if sum(|m| m.deaths) > 0.0 {
        stats.kd = Some((sum(|m| m.kills) / sum(|m| m.deaths) * 100.0).round() / 100.0);
    }
    if let Some(rank) = recent.iter().find(|m| m.mode == "competitive").and_then(|m| rank_of(m.tier)) {
        stats.rank = Some(rank.to_string());
    }
    stats
}

#[cfg(test)]
mod tests {
    use super::*;

    const ME: &str = "me-puuid";

    fn details() -> Value {
        json!({
            "matchInfo": { "matchId": "m1", "gameStartMillis": 1_700_000_000_000i64, "queueID": "competitive",
                           "mapId": "/Game/Maps/Ascent/Ascent" },
            "players": [
                { "subject": ME, "teamId": "Blue", "characterId": "AAA", "competitiveTier": 7,
                  "stats": { "kills": 2, "deaths": 1, "assists": 3 } },
                { "subject": "foe", "teamId": "Red", "characterId": "bbb" }
            ],
            "teams": [{ "teamId": "Blue", "won": true }, { "teamId": "Red", "won": false }],
            "roundResults": [
                { "roundNum": 0, "playerStats": [
                    { "subject": ME, "damage": [{ "headshots": 1, "bodyshots": 3, "legshots": 0, "damage": 150 }],
                      "kills": [{ "killer": ME, "victim": "foe", "timeSinceGameStartMillis": 5000, "timeSinceRoundStartMillis": 4000,
                                  "finishingDamage": { "damageItem": "vandal" } }] },
                    { "subject": "foe", "kills": [{ "killer": "foe", "victim": ME, "timeSinceGameStartMillis": 3000 }] }
                ]},
                { "roundNum": 1, "playerStats": [{ "subject": ME, "damage": [{ "headshots": 0, "bodyshots": 1, "legshots": 1, "damage": 90 }] }] }
            ]
        })
    }

    fn agents() -> HashMap<String, String> {
        HashMap::from([("aaa".into(), "Jett".into()), ("bbb".into(), "Sage".into())])
    }

    #[test]
    fn reads_the_players_numbers_and_fights() {
        let (m, timeline) = parse_match(&details(), ME, &agents()).unwrap();
        assert_eq!((m.match_id.as_str(), m.map.as_str(), m.agent.as_str(), m.won), ("m1", "Ascent", "Jett", true));
        assert_eq!((m.kills, m.deaths, m.assists, m.rounds, m.damage), (2, 1, 3, 2, 240));
        assert_eq!((m.headshots, m.bodyshots, m.legshots, m.tier), (1, 4, 1, 7));
        let fights = timeline["fights"].as_array().unwrap();
        assert_eq!(fights[0]["result"], "death");
        assert_eq!(fights[1]["vsAgent"], "Sage");
    }

    #[test]
    fn not_in_the_match_gives_nothing() {
        assert!(parse_match(&details(), "someone-else", &agents()).is_none());
    }

    #[test]
    fn tiers_map_to_ranks() {
        assert_eq!(rank_of(3), Some("Iron"));
        assert_eq!(tier_name(6).as_deref(), Some("Bronze 1"));
        assert_eq!(tier_name(27).as_deref(), Some("Radiant"));
        assert_eq!(rank_of(0), None);
    }

    #[test]
    fn coach_stats_use_recent_matches_and_keep_sensitivity() {
        let (m, _) = parse_match(&details(), ME, &agents()).unwrap();
        let before = MatchStats { dpi: Some(800.0), sens: Some(0.4), ..Default::default() };
        let s = coach_stats(&[m], before);
        assert_eq!((s.hs, s.adr, s.kd), (Some(16.7), Some(120.0), Some(2.0)));
        assert_eq!(s.rank.as_deref(), Some("Bronze"));
        assert_eq!((s.dpi, s.sens), (Some(800.0), Some(0.4)));
    }
}
