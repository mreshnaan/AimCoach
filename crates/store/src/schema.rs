//! Database schema, migrated forward with `PRAGMA user_version` (one entry per version, never edited once shipped).
use anyhow::Result;
use rusqlite::Connection;

const MIGRATIONS: &[&str] = &[
    // 1: coach data, settings and clip results
    "CREATE TABLE tests (id INTEGER PRIMARY KEY, d TEXT NOT NULL, skills TEXT NOT NULL, raw TEXT);
     CREATE TABLE drills (id INTEGER PRIMARY KEY, d TEXT NOT NULL, drill TEXT NOT NULL, score INTEGER NOT NULL);
     CREATE TABLE logs (id INTEGER PRIMARY KEY, d TEXT NOT NULL, task TEXT NOT NULL, score INTEGER NOT NULL);
     CREATE TABLE done (day TEXT NOT NULL, block TEXT NOT NULL, PRIMARY KEY (day, block));
     CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
     CREATE TABLE clips (
         key TEXT PRIMARY KEY, recorded_at TEXT NOT NULL, duration REAL NOT NULL,
         kills INTEGER NOT NULL, deaths INTEGER NOT NULL, headshots INTEGER NOT NULL, shots INTEGER NOT NULL,
         killer_agent TEXT, json TEXT NOT NULL);
     CREATE INDEX clips_by_time ON clips (recorded_at DESC);",
    // 2: full matches from the built-in recorder (the video is deleted once analysed)
    "CREATE TABLE matches (
         id INTEGER PRIMARY KEY, started_at TEXT NOT NULL, ended_at TEXT, duration REAL NOT NULL DEFAULT 0,
         status TEXT NOT NULL, video TEXT, kills INTEGER NOT NULL DEFAULT 0, deaths INTEGER NOT NULL DEFAULT 0,
         headshots INTEGER NOT NULL DEFAULT 0, shots INTEGER NOT NULL DEFAULT 0, error TEXT, json TEXT);
     CREATE INDEX matches_by_time ON matches (started_at DESC);",
    // 3: the player's own matches read from the local Riot Client (optional, exact stats)
    "CREATE TABLE riot_matches (
         match_id TEXT PRIMARY KEY, started_ms INTEGER NOT NULL, mode TEXT NOT NULL, map TEXT NOT NULL, agent TEXT NOT NULL,
         won INTEGER NOT NULL, kills INTEGER NOT NULL, deaths INTEGER NOT NULL, assists INTEGER NOT NULL,
         rounds INTEGER NOT NULL, damage INTEGER NOT NULL, headshots INTEGER NOT NULL, bodyshots INTEGER NOT NULL,
         legshots INTEGER NOT NULL, tier INTEGER NOT NULL, json TEXT NOT NULL);
     CREATE INDEX riot_matches_by_time ON riot_matches (started_ms DESC);",
];

/// Applies the migrations the database has not seen yet.
pub fn migrate(conn: &mut Connection) -> Result<()> {
    let version: usize = conn.query_row("PRAGMA user_version", [], |r| r.get(0))?;
    for (i, sql) in MIGRATIONS.iter().enumerate().skip(version) {
        let tx = conn.transaction()?;
        tx.execute_batch(sql)?;
        tx.pragma_update(None, "user_version", i + 1)?;
        tx.commit()?;
    }
    Ok(())
}

pub fn version(conn: &Connection) -> Result<usize> {
    Ok(conn.query_row("PRAGMA user_version", [], |r| r.get(0))?)
}

pub const LATEST: usize = MIGRATIONS.len();
