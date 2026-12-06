//! Aim tests (full assessments).
use anyhow::Result;
use coach::model::AimTest;
use rusqlite::{params, Connection};

pub struct Tests<'a>(pub(crate) &'a Connection);

impl Tests<'_> {
    /// Oldest first.
    pub fn list(&self) -> Result<Vec<AimTest>> {
        let mut stmt = self.0.prepare("SELECT d, skills, raw FROM tests ORDER BY id")?;
        let rows = stmt.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get::<_, Option<String>>(2)?)))?;
        rows.map(|row| {
            let (d, skills, raw) = row?;
            Ok(AimTest { d, skills: serde_json::from_str(&skills)?, raw: raw.map(|s| serde_json::from_str(&s)).transpose()? })
        }).collect()
    }

    pub fn add(&self, t: &AimTest) -> Result<()> {
        let raw = t.raw.as_ref().map(serde_json::to_string).transpose()?;
        self.0.execute("INSERT INTO tests (d, skills, raw) VALUES (?1, ?2, ?3)",
                       params![t.d, serde_json::to_string(&t.skills)?, raw])?;
        Ok(())
    }
}
