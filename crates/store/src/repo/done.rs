//! Plan blocks ticked off, per day.
use std::collections::BTreeMap;

use anyhow::Result;
use rusqlite::{params, Connection};

pub struct Done<'a>(pub(crate) &'a Connection);

impl Done<'_> {
    /// Day key -> block ids, in the order they were ticked.
    pub fn all(&self) -> Result<BTreeMap<String, Vec<String>>> {
        let mut stmt = self.0.prepare("SELECT day, block FROM done ORDER BY day, rowid")?;
        let mut out: BTreeMap<String, Vec<String>> = BTreeMap::new();
        for row in stmt.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))? {
            let (day, block) = row?;
            out.entry(day).or_default().push(block);
        }
        Ok(out)
    }

    pub fn for_day(&self, day: &str) -> Result<Vec<String>> {
        Ok(self.all()?.remove(day).unwrap_or_default())
    }

    pub fn set(&self, day: &str, block: &str, done: bool) -> Result<()> {
        let sql = if done {
            "INSERT OR IGNORE INTO done (day, block) VALUES (?1, ?2)"
        } else {
            "DELETE FROM done WHERE day = ?1 AND block = ?2"
        };
        self.0.execute(sql, params![day, block])?;
        Ok(())
    }
}
