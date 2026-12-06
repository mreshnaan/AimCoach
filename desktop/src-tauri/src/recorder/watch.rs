//! The watcher loop: starts a recording when Valorant starts, stops it when the game closes.
use std::path::PathBuf;
use std::time::Duration;

use chrono::Local;
use tauri::{AppHandle, Manager};

use super::capture::Capture;
use super::game::{self, GAME_PROCESS};
use super::Recorder;
use crate::app_settings::{AppSettings, ClipSource};
use crate::state::AppState;

const POLL: Duration = Duration::from_secs(2);

struct Live {
    id: i64,
    capture: Capture,
}

pub fn run(handle: &AppHandle) {
    let app = handle.state::<AppState>();
    let recorder = handle.state::<Recorder>();
    let mut live: Option<Live> = None;
    // after a failed start, wait for the game to close before trying again (no retry every 2 s)
    let mut gave_up = false;
    loop {
        std::thread::sleep(POLL);
        let Ok(settings) = AppSettings::load(&app.store()) else { continue };
        let running = game::running(GAME_PROCESS);
        let wanted = settings.clip_source == ClipSource::Recorder && running;
        recorder.update(handle, |s| {
            s.source = settings.clip_source;
            s.game_running = running;
        });
        if !running {
            gave_up = false;
        }
        let should_stop = live.as_mut().is_some_and(|l| !wanted || !l.capture.alive());
        match live.take() {
            None if wanted && !gave_up => match start(&app, &settings) {
                Ok(l) => {
                    let since = Local::now().format("%Y-%m-%dT%H:%M:%S").to_string();
                    recorder.update(handle, |s| { s.recording = Some((l.id, since)); s.error = None; });
                    live = Some(l);
                }
                Err(e) => {
                    gave_up = true;
                    recorder.update(handle, |s| s.error = Some(format!("Recording didn't start: {e:#}")));
                }
            },
            Some(l) if should_stop => {
                let crashed = wanted;
                finish(&app, &recorder, l);
                recorder.update(handle, |s| {
                    s.recording = None;
                    if crashed {
                        s.error = Some("FFmpeg stopped during the match; the part recorded will be analysed.".into());
                    }
                });
                gave_up = crashed;
            }
            other => live = other,
        }
    }
}

fn start(app: &AppState, settings: &AppSettings) -> anyhow::Result<Live> {
    let now = Local::now();
    let path: PathBuf = settings.recorder.dir().join(format!("AimCoach_{}.mp4", now.format("%Y-%m-%d_%H-%M-%S")));
    let capture = Capture::start(&settings.tools().ffmpeg, &settings.recorder, path)?;
    let id = app.store().matches().start(&now.format("%Y-%m-%dT%H:%M:%S").to_string(), &capture.path.display().to_string())?;
    Ok(Live { id, capture })
}

fn finish(app: &AppState, recorder: &Recorder, live: Live) {
    let secs = live.capture.stop();
    let ended = Local::now().format("%Y-%m-%dT%H:%M:%S").to_string();
    if app.store().matches().ended(live.id, &ended, (secs * 10.0).round() / 10.0).is_ok() {
        recorder.queue(live.id);
    }
}
