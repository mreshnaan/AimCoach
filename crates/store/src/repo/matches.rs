//! Full matches from the built-in recorder: kept for good, while the video is deleted once analysed.
use anyhow::{bail, Result};
use rusqlite::{params, Connection, OptionalExtension, Row};
use serde::Serialize;

/// Where a match is in its life: being recorded, waiting for or in analysis, analysed, or failed.
#[derive(Serialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum MatchStatus {
    Recording,
    Analysing,
    Done,
    Failed,
}

impl MatchStatus {
    fn as_str(self) -> &'static str {
        match self {
            MatchStatus::Recording => "recording",
            MatchStatus::Analysing => "analysing",
            MatchStatus::Done => "done",
            MatchStatus::Failed => "failed",
        }
    }

    fn parse(s: &str) -> MatchStatus {
        match s {
            "recording" => MatchStatus::Recording,
            "analysing" => MatchStatus::Analysing,
            "done" => MatchStatus::Done,
            _ => MatchStatus::Failed,
        }
    }
}

/// One match for the list (the full analysis JSON stays in the database).
#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct MatchRow {
    pub id: i64,
    pub started_at: String,
    pub ended_at: Option<String>,
    pub duration: f64,
    pub status: MatchStatus,
    /// The recording, until it is analysed and deleted.
    pub video: Option<String>,
    pub kills: u32,
    pub deaths: u32,
    pub headshots: u32,
    pub shots: i64,
    pub error: Option<String>,
}

/// What the analyser found in a match.
#[derive(Clone, Debug, PartialEq)]
pub struct MatchResult {
    pub kills: u32,
    pub deaths: u32,
    pub headshots: u32,
    pub shots: i64,
    pub json: String,
}

#[derive(Serialize, Debug, Default, PartialEq)]
pub struct MatchTotals {
    pub matches: u64,
    pub kills: u64,
    pub deaths: u64,
    pub headshots: u64,
    pub shots: i64,
    /// Seconds of play recorded.
    pub seconds: f64,
}

pub struct Matches<'a>(pub(crate) &'a Connection);

const COLUMNS: &str = "id, started_at, ended_at, duration, status, video, kills, deaths, headshots, shots, error";

fn row(r: &Row) -> rusqlite::Result<MatchRow> {
    Ok(MatchRow {
        id: r.get(0)?, started_at: r.get(1)?, ended_at: r.get(2)?, duration: r.get(3)?,
        status: MatchStatus::parse(&r.get::<_, String>(4)?), video: r.get(5)?, kills: r.get(6)?, deaths: r.get(7)?,
        headshots: r.get(8)?, shots: r.get(9)?, error: r.get(10)?,
    })
}

impl Matches<'_> {
    /// A recording has started. Returns the match id.
    pub fn start(&self, started_at: &str, video: &str) -> Result<i64> {
        self.0.execute("INSERT INTO matches (started_at, status, video) VALUES (?1, ?2, ?3)",
                       params![started_at, MatchStatus::Recording.as_str(), video])?;
        Ok(self.0.last_insert_rowid())
    }

    /// The recording ended; the match now waits for analysis.
    pub fn ended(&self, id: i64, ended_at: &str, duration: f64) -> Result<()> {
        self.update("UPDATE matches SET ended_at = ?2, duration = ?3, status = ?4 WHERE id = ?1",
                    params![id, ended_at, duration, MatchStatus::Analysing.as_str()])
    }

    /// Back in the analysis queue (a retry, or the app closed during analysis).
    pub fn requeue(&self, id: i64) -> Result<()> {
        self.update("UPDATE matches SET status = ?2, error = NULL WHERE id = ?1",
                    params![id, MatchStatus::Analysing.as_str()])
    }

    pub fn analysed(&self, id: i64, r: &MatchResult) -> Result<()> {
        self.update("UPDATE matches SET kills = ?2, deaths = ?3, headshots = ?4, shots = ?5, json = ?6, status = ?7, \
                     error = NULL WHERE id = ?1",
                    params![id, r.kills, r.deaths, r.headshots, r.shots, r.json, MatchStatus::Done.as_str()])
    }

    pub fn failed(&self, id: i64, error: &str) -> Result<()> {
        self.update("UPDATE matches SET status = ?2, error = ?3 WHERE id = ?1",
                    params![id, MatchStatus::Failed.as_str(), error])
    }

    /// The video file was deleted.
    pub fn video_removed(&self, id: i64) -> Result<()> {
        self.update("UPDATE matches SET video = NULL WHERE id = ?1", params![id])
    }

    pub fn get(&self, id: i64) -> Result<Option<MatchRow>> {
        let sql = format!("SELECT {COLUMNS} FROM matches WHERE id = ?1");
        Ok(self.0.query_row(&sql, [id], row).optional()?)
    }

    /// Newest first.
    pub fn list(&self, limit: usize) -> Result<Vec<MatchRow>> {
        self.query(&format!("SELECT {COLUMNS} FROM matches ORDER BY started_at DESC, id DESC LIMIT {limit}"))
    }

    /// The analyser's full results of the newest analysed matches.
    pub fn results(&self, limit: usize) -> Result<Vec<String>> {
        let mut stmt = self.0.prepare(&format!(
            "SELECT json FROM matches WHERE status = '{}' AND json IS NOT NULL AND json != '' ORDER BY started_at DESC LIMIT ?1",
            MatchStatus::Done.as_str()))?;
        let rows = stmt.query_map([limit as i64], |r| r.get(0))?;
        Ok(rows.collect::<rusqlite::Result<_>>()?)
    }

    /// Matches whose recording or analysis did not finish, oldest first.
    pub fn unfinished(&self) -> Result<Vec<MatchRow>> {
        self.query(&format!("SELECT {COLUMNS} FROM matches WHERE status IN ('recording', 'analysing') ORDER BY id"))
    }

    pub fn delete(&self, id: i64) -> Result<bool> {
        Ok(self.0.execute("DELETE FROM matches WHERE id = ?1", [id])? > 0)
    }

    /// Totals over analysed matches.
    pub fn totals(&self) -> Result<MatchTotals> {
        Ok(self.0.query_row(
            "SELECT COUNT(*), COALESCE(SUM(kills), 0), COALESCE(SUM(deaths), 0), COALESCE(SUM(headshots), 0), \
             COALESCE(SUM(shots), 0), COALESCE(SUM(duration), 0) FROM matches WHERE status = 'done'",
            [],
            |r| Ok(MatchTotals { matches: r.get(0)?, kills: r.get(1)?, deaths: r.get(2)?, headshots: r.get(3)?,
                                 shots: r.get(4)?, seconds: r.get(5)? }),
        )?)
    }

    fn query(&self, sql: &str) -> Result<Vec<MatchRow>> {
        let mut stmt = self.0.prepare(sql)?;
        let rows = stmt.query_map([], row)?;
        Ok(rows.collect::<rusqlite::Result<_>>()?)
    }

    fn update(&self, sql: &str, p: impl rusqlite::Params) -> Result<()> {
        if self.0.execute(sql, p)? == 0 {
            bail!("no such match");
        }
        Ok(())
    }
}
