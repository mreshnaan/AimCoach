//! AimCoach's SQLite database: the player's coach data, settings, clip results and recorded matches.
//! The app owns one [`Store`]; each table is reached through its repository.
pub mod import;
pub mod repo;
pub mod schema;

use std::path::Path;

use anyhow::Result;
use coach::State;
use rusqlite::Connection;

use repo::{clips::Clips, done::Done, drills::Drills, logs::Logs, matches::Matches, riot::RiotMatches, settings::Settings, tests::Tests};

pub use repo::clips::{ClipRow, ClipTotals};
pub use repo::logs::LogRow;
pub use repo::matches::{MatchResult, MatchRow, MatchStatus, MatchTotals};
pub use repo::riot::RiotMatch;

/// Settings keys used by the coach.
pub const MATCH_STATS: &str = "match_stats";
pub const SAMPLE: &str = "sample";

pub struct Store {
    conn: Connection,
}

impl Store {
    /// Opens (creating if needed) and migrates the database file.
    pub fn open(path: &Path) -> Result<Store> {
        if let Some(dir) = path.parent() {
            std::fs::create_dir_all(dir)?;
        }
        Self::with(Connection::open(path)?)
    }

    pub fn open_in_memory() -> Result<Store> {
        Self::with(Connection::open_in_memory()?)
    }

    fn with(mut conn: Connection) -> Result<Store> {
        conn.pragma_update(None, "journal_mode", "WAL")?;
        // with WAL, NORMAL is crash-safe and avoids a disk sync on every write
        conn.pragma_update(None, "synchronous", "NORMAL")?;
        conn.pragma_update(None, "foreign_keys", "ON")?;
        schema::migrate(&mut conn)?;
        Ok(Store { conn })
    }

    pub fn tests(&self) -> Tests<'_> { Tests(&self.conn) }
    pub fn drills(&self) -> Drills<'_> { Drills(&self.conn) }
    pub fn logs(&self) -> Logs<'_> { Logs(&self.conn) }
    pub fn done(&self) -> Done<'_> { Done(&self.conn) }
    pub fn settings(&self) -> Settings<'_> { Settings(&self.conn) }
    pub fn clips(&self) -> Clips<'_> { Clips(&self.conn) }
    pub fn matches(&self) -> Matches<'_> { Matches(&self.conn) }
    pub fn riot_matches(&self) -> RiotMatches<'_> { RiotMatches(&self.conn) }

    pub fn schema_version(&self) -> Result<usize> {
        schema::version(&self.conn)
    }

    /// Everything the coach needs, read from the tables.
    pub fn load_state(&self) -> Result<State> {
        Ok(State {
            sample: self.settings().get_json(SAMPLE)?.unwrap_or(false),
            tests: self.tests().list()?,
            drills: self.drills().list()?,
            logs: self.logs().list()?,
            val: self.settings().get_json(MATCH_STATS)?.unwrap_or_default(),
            done: self.done().all()?,
        })
    }

    /// Replaces all coach data (not clips or other settings) with `state`, in one transaction.
    pub fn replace_state(&mut self, state: &State) -> Result<()> {
        let tx = self.conn.transaction()?;
        tx.execute_batch("DELETE FROM tests; DELETE FROM drills; DELETE FROM logs; DELETE FROM done;")?;
        let (tests, drills, logs, done, settings) = (Tests(&tx), Drills(&tx), Logs(&tx), Done(&tx), Settings(&tx));
        state.tests.iter().try_for_each(|t| tests.add(t))?;
        state.drills.iter().try_for_each(|d| drills.add(d))?;
        state.logs.iter().try_for_each(|l| logs.add(l).map(drop))?;
        for (day, blocks) in &state.done {
            blocks.iter().try_for_each(|b| done.set(day, b, true))?;
        }
        settings.set_json(SAMPLE, &state.sample)?;
        settings.set_json(MATCH_STATS, &state.val)?;
        tx.commit()?;
        Ok(())
    }
}
