//! Matches screen: recorded matches kept long-term, the recorder's status, retry and delete.
use std::path::Path;

use store::{MatchRow, MatchStatus, MatchTotals};
use tauri::State as Tauri;

use crate::error::CmdResult;
use crate::recorder::{remove_video, Recorder, RecorderStatus};
use crate::state::AppState;

#[tauri::command]
pub fn matches(app: Tauri<AppState>, limit: usize) -> CmdResult<Vec<MatchRow>> {
    Ok(app.store().matches().list(limit)?)
}

#[tauri::command]
pub fn match_totals(app: Tauri<AppState>) -> CmdResult<MatchTotals> {
    Ok(app.store().matches().totals()?)
}

#[tauri::command]
pub fn recorder_status(recorder: Tauri<Recorder>) -> RecorderStatus {
    recorder.status()
}

/// Analyses a failed match again (its video must still be there).
#[tauri::command]
pub fn retry_match(app: Tauri<AppState>, recorder: Tauri<Recorder>, id: i64) -> CmdResult<()> {
    let row = app.store().matches().get(id)?.ok_or_else(|| anyhow::anyhow!("no such match"))?;
    if row.status != MatchStatus::Failed {
        return Err(anyhow::anyhow!("only a failed match can be retried").into());
    }
    if !row.video.as_deref().is_some_and(|v| Path::new(v).is_file()) {
        return Err(anyhow::anyhow!("the recording is gone, so this match can't be analysed again").into());
    }
    app.store().matches().requeue(id)?;
    recorder.queue(id);
    Ok(())
}

/// Deletes a match and its video, unless it is still being recorded or analysed.
#[tauri::command]
pub fn delete_match(app: Tauri<AppState>, id: i64) -> CmdResult<bool> {
    let store = app.store();
    let Some(row) = store.matches().get(id)? else { return Ok(false) };
    if matches!(row.status, MatchStatus::Recording | MatchStatus::Analysing) {
        return Err(anyhow::anyhow!("wait until this match is recorded and analysed").into());
    }
    if let Some(video) = &row.video {
        remove_video(Path::new(video))?;
    }
    Ok(store.matches().delete(id)?)
}
