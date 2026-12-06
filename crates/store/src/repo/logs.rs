//! Aim Lab results the player logged.
use anyhow::Result;
use coach::model::AimlabLog;
use rusqlite::{params, Connection};

pub struct Logs<'a>(pub(crate) &'a Connection);

impl Logs<'_> {
    pub fn list(&self) -> Result<Vec<AimlabLog>> {
        let mut stmt = self.0.prepare("SELECT d, task, score FROM logs ORDER BY id")?;
        let rows = stmt.query_map([], |r| Ok(AimlabLog { d: r.get(0)?, task: r.get(1)?, score: r.get(2)? }))?;
        Ok(rows.collect::<rusqlite::Result<_>>()?)
    }

    pub fn add(&self, log: &AimlabLog) -> Result<()> {
        self.0.execute("INSERT INTO logs (d, task, score) VALUES (?1, ?2, ?3)", params![log.d, log.task, log.score])?;
        Ok(())
    }
}
