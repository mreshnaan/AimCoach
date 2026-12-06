//! Progress screen: test history, drill runs and the Aim Lab log.
use coach::data::{AIMLAB_TASKS, RANKS};
use coach::model::{AimTest, AimlabLog, DrillRun};
use coach::score::overall;
use serde::Serialize;
use store::LogRow;
use tauri::State as Tauri;

use super::parse_date;
use crate::error::CmdResult;
use crate::state::{today, AppState};

/// A test with its aim score (mean of the five skills).
#[derive(Serialize)]
pub struct TestRow {
    #[serde(flatten)]
    pub test: AimTest,
    pub overall: u32,
}

#[derive(Serialize)]
pub struct Progress {
    pub tests: Vec<TestRow>,
    pub drills: Vec<DrillRun>,
    pub logs: Vec<LogRow>,
    pub tasks: [&'static str; 9],
    pub ranks: Vec<super::coach::Rank>,
}

#[tauri::command]
pub fn progress(app: Tauri<AppState>) -> CmdResult<Progress> {
    let store = app.store();
    let s = store.load_state()?;
    let tests = s.tests.into_iter().map(|test| TestRow { overall: overall(&test.skills), test }).collect();
    let ranks = RANKS.into_iter().map(Into::into).collect();
    Ok(Progress { tests, drills: s.drills, logs: store.logs().rows()?, tasks: AIMLAB_TASKS, ranks })
}

/// Logs an Aim Lab run (default date: today). Returns the task's best score before this run (0 = first).
#[tauri::command]
pub fn add_log(app: Tauri<AppState>, task: String, score: u32, date: Option<String>) -> CmdResult<u32> {
    if !AIMLAB_TASKS.contains(&task.as_str()) || score == 0 {
        return Err(anyhow::anyhow!("pick a task and enter a score above 0").into());
    }
    let d = match date {
        Some(d) => coach::dates::day_key(parse_date(&d)?),
        None => coach::dates::day_key(today()),
    };
    let mut store = app.store();
    super::train::leave_sample(&mut store)?;
    let best = store.load_state()?.best_log(&task);
    store.logs().add(&AimlabLog { d, task, score })?;
    Ok(best)
}

#[tauri::command]
pub fn delete_log(app: Tauri<AppState>, id: i64) -> CmdResult<bool> {
    Ok(app.store().logs().delete(id)?)
}
