//! Tauri commands, one module per screen. Each is a thin call into `coach`, `store` or `analyzer`.
pub mod ask;
pub mod clips;
pub mod coach;
pub mod matches;
pub mod plan;
pub mod progress;
pub mod range;
pub mod riot;
pub mod settings;
pub mod train;
pub mod videos;

use chrono::NaiveDate;

use crate::error::AppError;

/// "YYYY-MM-DD" from the UI.
pub(crate) fn parse_date(s: &str) -> Result<NaiveDate, AppError> {
    ::coach::dates::parse_day(s).ok_or_else(|| anyhow::anyhow!("bad date {s:?}").into())
}
