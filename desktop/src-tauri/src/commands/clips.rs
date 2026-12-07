//! Clips screen: analysed clips, analysing new ones (or videos you pick) in the background, importing saved results.
use std::collections::HashSet;
use std::path::PathBuf;
use std::sync::atomic::Ordering;

use analyzer::clips::{clip_key, find};
use analyzer::runner::{self, RunEvent, RunOptions};
use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State as Tauri};

use crate::app_settings::AppSettings;
use crate::clip_import;
use crate::clip_row::clip_row;
use crate::error::CmdResult;
use crate::state::AppState;

pub const PROGRESS_EVENT: &str = "analysis-progress";

/// A clip row for the list (without the full JSON).
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ClipSummary {
    pub key: String,
    pub recorded_at: String,
    pub duration: f64,
    pub kills: u32,
    pub deaths: u32,
    pub headshots: u32,
    pub shots: i64,
    pub killer_agent: Option<String>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Progress {
    pub done: usize,
    pub total: usize,
    pub clip: String,
    pub error: Option<String>,
    pub finished: bool,
}

#[tauri::command]
pub fn clips(app: Tauri<AppState>, limit: usize) -> CmdResult<Vec<ClipSummary>> {
    let rows = app.store().clips().list(limit)?;
    Ok(rows.into_iter().map(|r| ClipSummary {
        key: r.key, recorded_at: r.recorded_at, duration: r.duration, kills: r.kills, deaths: r.deaths,
        headshots: r.headshots, shots: r.shots, killer_agent: r.killer_agent,
    }).collect())
}

#[tauri::command]
pub fn clip_totals(app: Tauri<AppState>) -> CmdResult<store::ClipTotals> {
    Ok(app.store().clips().totals()?)
}

/// Starts analysing clips that are not in the database yet. Returns how many; progress comes as events.
#[tauri::command]
pub fn analyse_clips(handle: AppHandle, app: Tauri<AppState>) -> CmdResult<usize> {
    exclusive(&app, || {
        let settings = AppSettings::load(&app.store())?;
        let known: HashSet<String> = app.store().clips().keys()?.into_iter().collect();
        let (found, _) = find(&[settings.clip_dir()]);
        let todo: Vec<PathBuf> = found.into_iter().filter(|c| !known.contains(&clip_key(c))).collect();
        start(&handle, &app, &settings, todo)
    })
}

/// Analyses video files you picked (any name, analysed again if already done). Returns how many.
#[tauri::command]
pub fn import_videos(handle: AppHandle, app: Tauri<AppState>, paths: Vec<String>) -> CmdResult<usize> {
    let todo: Vec<PathBuf> = paths.into_iter().map(PathBuf::from).filter(|p| p.is_file()).collect();
    if todo.is_empty() {
        return Err(anyhow::anyhow!("none of those files could be found").into());
    }
    exclusive(&app, || start(&handle, &app, &AppSettings::load(&app.store())?, todo))
}

/// Runs `go` unless an analysis is already running; keeps the flag set only if it started one.
fn exclusive(app: &AppState, go: impl FnOnce() -> CmdResult<usize>) -> CmdResult<usize> {
    if app.analysing.swap(true, Ordering::SeqCst) {
        return Err(anyhow::anyhow!("analysis is already running").into());
    }
    let started = go();
    if !matches!(started, Ok(n) if n > 0) {
        app.analysing.store(false, Ordering::SeqCst);
    }
    started
}

fn start(handle: &AppHandle, app: &AppState, settings: &AppSettings, todo: Vec<PathBuf>) -> CmdResult<usize> {
    if settings.player_name.trim().is_empty() {
        return Err(anyhow::anyhow!("set your Riot name in Settings first").into());
    }
    let total = todo.len();
    if total == 0 {
        return Ok(0);
    }
    let opts = RunOptions {
        player: settings.player_name.clone(), out: app.paths.analysis.clone(), models: app.paths.models.clone(),
        workers: runner::default_workers(), tools: settings.tools(),
    };
    let handle = handle.clone();
    std::thread::spawn(move || run(handle, todo, opts));
    Ok(total)
}

fn run(handle: AppHandle, todo: Vec<PathBuf>, opts: RunOptions) {
    let total = todo.len();
    let app = handle.state::<AppState>();
    let mut done = 0;
    let emit = |p: Progress| { let _ = handle.emit(PROGRESS_EVENT, p); };
    let outcome = runner::analyse_all(todo, &opts, |event| {
        done += 1;
        let (path, error) = match event {
            RunEvent::Done { path, result, .. } => {
                let saved = clip_row(&result).and_then(|row| app.store().clips().upsert(&row));
                (path, saved.err().map(|e| format!("{e:#}")))
            }
            RunEvent::Failed { path, error } => (path, Some(error)),
        };
        emit(Progress { done, total, clip: clip_key(&path), error, finished: false });
    });
    app.analysing.store(false, Ordering::SeqCst);
    emit(Progress { done, total, clip: String::new(), error: outcome.err().map(|e| format!("{e:#}")), finished: true });
}

/// Imports saved analyser results (`*.json`) from a folder, default: every folder that may hold results.
/// Returns how many clips were imported.
#[tauri::command]
pub fn import_analysis_dir(app: Tauri<AppState>, dir: Option<String>) -> CmdResult<usize> {
    let dirs = match dir {
        Some(d) => vec![PathBuf::from(d)],
        None => clip_import::known_dirs(&app.paths.analysis),
    };
    let store = app.store();
    Ok(dirs.iter().try_fold(0, |n, d| clip_import::import_dir(&store, d).map(|k| n + k))?)
}
