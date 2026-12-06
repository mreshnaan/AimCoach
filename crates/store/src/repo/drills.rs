//! Single drill runs outside a full assessment.
use anyhow::Result;
use coach::model::DrillRun;
use rusqlite::{params, Connection};

pub struct Drills<'a>(pub(crate) &'a Connection);

impl Drills<'_> {
    pub fn list(&self) -> Result<Vec<DrillRun>> {
        let mut stmt = self.0.prepare("SELECT d, drill, score FROM drills ORDER BY id")?;
        let rows = stmt.query_map([], |r| Ok(DrillRun { d: r.get(0)?, drill: r.get(1)?, score: r.get(2)? }))?;
        Ok(rows.collect::<rusqlite::Result<_>>()?)
    }

    pub fn add(&self, run: &DrillRun) -> Result<()> {
        self.0.execute("INSERT INTO drills (d, drill, score) VALUES (?1, ?2, ?3)", params![run.d, run.drill, run.score])?;
        Ok(())
    }
}
