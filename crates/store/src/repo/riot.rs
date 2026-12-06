//! The player's own matches from the local Riot Client: exact kills, damage, hits, result and rank.
use anyhow::Result;
use rusqlite::{params, Connection, Row};
use serde::{Deserialize, Serialize};

#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct RiotMatch {
    pub match_id: String,
    /// Game start, epoch milliseconds.
    pub started_ms: i64,
    pub mode: String,
    pub map: String,
    pub agent: String,
    pub won: bool,
    pub kills: u32,
    pub deaths: u32,
    pub assists: u32,
    pub rounds: u32,
    pub damage: u32,
    pub headshots: u32,
    pub bodyshots: u32,
    pub legshots: u32,
    /// Competitive tier after the match (0 = unranked).
    pub tier: u32,
}

pub struct RiotMatches<'a>(pub(crate) &'a Connection);

const COLUMNS: &str = "match_id, started_ms, mode, map, agent, won, kills, deaths, assists, rounds, damage, \
                       headshots, bodyshots, legshots, tier";

fn row(r: &Row) -> rusqlite::Result<RiotMatch> {
    Ok(RiotMatch {
        match_id: r.get(0)?, started_ms: r.get(1)?, mode: r.get(2)?, map: r.get(3)?, agent: r.get(4)?, won: r.get(5)?,
        kills: r.get(6)?, deaths: r.get(7)?, assists: r.get(8)?, rounds: r.get(9)?, damage: r.get(10)?,
        headshots: r.get(11)?, bodyshots: r.get(12)?, legshots: r.get(13)?, tier: r.get(14)?,
    })
}

impl RiotMatches<'_> {
    /// Inserts or replaces a match; `json` is the fight timeline kept for the per-fight report.
    pub fn upsert(&self, m: &RiotMatch, json: &str) -> Result<()> {
        self.0.execute(
            &format!("INSERT OR REPLACE INTO riot_matches ({COLUMNS}, json) \
                      VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16)"),
            params![m.match_id, m.started_ms, m.mode, m.map, m.agent, m.won, m.kills, m.deaths, m.assists, m.rounds,
                    m.damage, m.headshots, m.bodyshots, m.legshots, m.tier, json],
        )?;
        Ok(())
    }

    pub fn has(&self, match_id: &str) -> Result<bool> {
        Ok(self.0.query_row("SELECT EXISTS(SELECT 1 FROM riot_matches WHERE match_id = ?1)", [match_id], |r| r.get(0))?)
    }

    /// Newest first.
    pub fn list(&self, limit: usize) -> Result<Vec<RiotMatch>> {
        let mut stmt = self.0.prepare(&format!("SELECT {COLUMNS} FROM riot_matches ORDER BY started_ms DESC LIMIT ?1"))?;
        let rows = stmt.query_map([limit as i64], row)?;
        Ok(rows.collect::<rusqlite::Result<_>>()?)
    }
}
