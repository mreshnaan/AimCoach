//! Aim Lab results the player logged.
use anyhow::Result;
use coach::model::AimlabLog;
use rusqlite::{params, Connection};
use serde::Serialize;

/// A logged run with its row id (for deleting it).
#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct LogRow {
    pub id: i64,
    #[serde(flatten)]
    pub log: AimlabLog,
}

pub struct Logs<'a>(pub(crate) &'a Connection);

impl Logs<'_> {
    /// In the order they were logged.
    pub fn rows(&self) -> Result<Vec<LogRow>> {
        let mut stmt = self.0.prepare("SELECT id, d, task, score FROM logs ORDER BY id")?;
        let rows = stmt.query_map([], |r| {
            Ok(LogRow { id: r.get(0)?, log: AimlabLog { d: r.get(1)?, task: r.get(2)?, score: r.get(3)? } })
        })?;
        Ok(rows.collect::<rusqlite::Result<_>>()?)
    }

    pub fn list(&self) -> Result<Vec<AimlabLog>> {
        Ok(self.rows()?.into_iter().map(|r| r.log).collect())
    }

    pub fn add(&self, log: &AimlabLog) -> Result<i64> {
        self.0.execute("INSERT INTO logs (d, task, score) VALUES (?1, ?2, ?3)", params![log.d, log.task, log.score])?;
        Ok(self.0.last_insert_rowid())
    }

    /// Returns whether a row was deleted.
    pub fn delete(&self, id: i64) -> Result<bool> {
        Ok(self.0.execute("DELETE FROM logs WHERE id = ?1", [id])? > 0)
    }
}
