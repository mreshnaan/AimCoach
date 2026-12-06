//! Built-in full-match recorder: records while Valorant runs (when chosen as the clip source), analyses each
//! recording once the game closes, keeps the numbers for good and deletes the video.
mod capture;
mod game;
mod pipeline;
mod watch;

pub use pipeline::remove_video;

use std::sync::mpsc::{self, Sender};
use std::sync::Mutex;

use serde::Serialize;
use store::MatchStatus;
use tauri::{AppHandle, Emitter, Manager};

use crate::app_settings::ClipSource;
use crate::state::AppState;

pub const STATUS_EVENT: &str = "recorder-status";

/// What the recorder is doing, for the Matches screen.
#[derive(Serialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct RecorderStatus {
    pub source: ClipSource,
    pub game_running: bool,
    /// The match being recorded and when it started.
    pub recording: Option<(i64, String)>,
    pub analysing: Option<i64>,
    pub error: Option<String>,
}

pub struct Recorder {
    queue: Mutex<Sender<i64>>,
    status: Mutex<RecorderStatus>,
}

impl Recorder {
    /// Starts the watcher and the analysis worker, and picks up matches left unfinished last time.
    pub fn start(handle: &AppHandle) -> anyhow::Result<()> {
        let (tx, rx) = mpsc::channel();
        handle.manage(Recorder { queue: Mutex::new(tx), status: Mutex::new(RecorderStatus::default()) });
        resume_unfinished(handle)?;
        let h = handle.clone();
        std::thread::spawn(move || pipeline::worker(&h, rx));
        let h = handle.clone();
        std::thread::spawn(move || watch::run(&h));
        Ok(())
    }

    /// Adds a match to the analysis queue.
    pub fn queue(&self, id: i64) {
        let _ = self.queue.lock().unwrap_or_else(|p| p.into_inner()).send(id);
    }

    pub fn status(&self) -> RecorderStatus {
        self.status.lock().unwrap_or_else(|p| p.into_inner()).clone()
    }

    /// Changes the status and tells the UI when anything changed.
    pub fn update(&self, handle: &AppHandle, change: impl FnOnce(&mut RecorderStatus)) {
        let mut status = self.status.lock().unwrap_or_else(|p| p.into_inner());
        let before = status.clone();
        change(&mut status);
        if *status != before {
            let _ = handle.emit(STATUS_EVENT, status.clone());
        }
    }
}

/// A match still "recording" was cut off by a crash or the app closing: its video is analysed like any other.
fn resume_unfinished(handle: &AppHandle) -> anyhow::Result<()> {
    let app = handle.state::<AppState>();
    let recorder = handle.state::<Recorder>();
    let unfinished = app.store().matches().unfinished()?;
    for m in unfinished {
        let store = app.store();
        if m.status == MatchStatus::Recording {
            store.matches().ended(m.id, &m.started_at, m.duration)?;
        }
        match m.video.as_deref() {
            Some(v) if std::path::Path::new(v).is_file() => recorder.queue(m.id),
            _ => store.matches().failed(m.id, "the recording is missing")?,
        }
    }
    Ok(())
}
