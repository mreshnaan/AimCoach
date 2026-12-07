//! Clip analysis results: summary columns for lists, plus the analyser's full JSON.
use anyhow::Result;
use rusqlite::{params, Connection, Row};
use serde::{Deserialize, Serialize};

/// One analysed clip. `json` is the analyser's result as written to disk.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct ClipRow {
    pub key: String,
    pub recorded_at: String,
    pub duration: f64,
    pub kills: u32,
    pub deaths: u32,
    pub headshots: u32,
    pub shots: i64,
    pub killer_agent: Option<String>,
    pub json: String,
}

#[derive(Serialize, Debug, Default, PartialEq)]
pub struct ClipTotals {
    pub clips: u64,
    pub kills: u64,
    pub headshots: u64,
    pub deaths: u64,
    pub shots: i64,
}

pub struct Clips<'a>(pub(crate) &'a Connection);

const COLUMNS: &str = "key, recorded_at, duration, kills, deaths, headshots, shots, killer_agent, json";

fn row(r: &Row) -> rusqlite::Result<ClipRow> {
    Ok(ClipRow {
        key: r.get(0)?, recorded_at: r.get(1)?, duration: r.get(2)?, kills: r.get(3)?, deaths: r.get(4)?,
        headshots: r.get(5)?, shots: r.get(6)?, killer_agent: r.get(7)?, json: r.get(8)?,
    })
}

impl Clips<'_> {
    /// Inserts, or replaces the row with the same clip key.
    pub fn upsert(&self, c: &ClipRow) -> Result<()> {
        self.0.execute(&format!("INSERT OR REPLACE INTO clips ({COLUMNS}) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)"),
                       params![c.key, c.recorded_at, c.duration, c.kills, c.deaths, c.headshots, c.shots, c.killer_agent, c.json])?;
        Ok(())
    }

    /// Newest first.
    pub fn list(&self, limit: usize) -> Result<Vec<ClipRow>> {
        let mut stmt = self.0.prepare(&format!("SELECT {COLUMNS} FROM clips ORDER BY recorded_at DESC LIMIT ?1"))?;
        let rows = stmt.query_map([limit as i64], row)?;
        Ok(rows.collect::<rusqlite::Result<_>>()?)
    }

    /// The analyser's full result for one clip, or None.
    pub fn json(&self, key: &str) -> Result<Option<String>> {
        let mut stmt = self.0.prepare("SELECT json FROM clips WHERE key = ?1")?;
        let mut rows = stmt.query_map([key], |r| r.get(0))?;
        Ok(rows.next().transpose()?)
    }

    pub fn keys(&self) -> Result<Vec<String>> {
        let mut stmt = self.0.prepare("SELECT key FROM clips")?;
        let rows = stmt.query_map([], |r| r.get(0))?;
        Ok(rows.collect::<rusqlite::Result<_>>()?)
    }

    /// Totals over every clip, computed in SQLite.
    pub fn totals(&self) -> Result<ClipTotals> {
        Ok(self.0.query_row(
            "SELECT COUNT(*), COALESCE(SUM(kills), 0), COALESCE(SUM(headshots), 0), COALESCE(SUM(deaths), 0),
                    COALESCE(SUM(shots), 0) FROM clips",
            [],
            |r| Ok(ClipTotals { clips: r.get(0)?, kills: r.get(1)?, headshots: r.get(2)?, deaths: r.get(3)?, shots: r.get(4)? }),
        )?)
    }

    pub fn count(&self) -> Result<usize> {
        Ok(self.0.query_row("SELECT COUNT(*) FROM clips", [], |r| r.get(0))?)
    }
}
