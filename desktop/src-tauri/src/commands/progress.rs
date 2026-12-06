//! Progress screen: test history, drill runs and the Aim Lab log.
use coach::data::AIMLAB_TASKS;
use coach::model::{AimTest, AimlabLog, DrillRun};
use serde::Serialize;
use tauri::State as Tauri;

use crate::error::CmdResult;
use crate::state::{today, AppState};

#[derive(Serialize)]
pub struct Progress {
    pub tests: Vec<AimTest>,
    pub drills: Vec<DrillRun>,
    pub logs: Vec<AimlabLog>,
    pub tasks: [&'static str; 9],
}

#[tauri::command]
pub fn progress(app: Tauri<AppState>) -> CmdResult<Progress> {
    let s = app.store().load_state()?;
    Ok(Progress { tests: s.tests, drills: s.drills, logs: s.logs, tasks: AIMLAB_TASKS })
}

#[tauri::command]
pub fn add_log(app: Tauri<AppState>, task: String, score: u32) -> CmdResult<()> {
    if task.trim().is_empty() || score == 0 {
        return Err(anyhow::anyhow!("pick a task and enter a score above 0").into());
    }
    let mut store = app.store();
    super::train::leave_sample(&mut store)?;
    store.logs().add(&AimlabLog { d: coach::dates::day_key(today()), task, score })?;
    Ok(())
}
