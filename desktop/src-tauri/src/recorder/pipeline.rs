//! The analysis worker: one recorded match at a time, then the video is deleted (unless kept).
use std::path::{Path, PathBuf};
use std::sync::mpsc::Receiver;

use analyzer::runner::{self, RunEvent, RunOptions};
use store::MatchResult;
use tauri::{AppHandle, Manager};

use super::Recorder;
use crate::app_settings::AppSettings;
use crate::clip_row::clip_row;
use crate::state::AppState;

pub fn worker(handle: &AppHandle, queue: Receiver<i64>) {
    let app = handle.state::<AppState>();
    let recorder = handle.state::<Recorder>();
    for id in queue {
        recorder.update(handle, |s| s.analysing = Some(id));
        let outcome = analyse(&app, id);
        if let Err(e) = &outcome {
            let _ = app.store().matches().failed(id, &format!("{e:#}"));
        }
        recorder.update(handle, |s| s.analysing = None);
    }
}

fn analyse(app: &AppState, id: i64) -> anyhow::Result<()> {
    let (settings, video) = {
        let store = app.store();
        let row = store.matches().get(id)?.ok_or_else(|| anyhow::anyhow!("match {id} is gone"))?;
        (AppSettings::load(&store)?, row.video)
    };
    let video = PathBuf::from(video.ok_or_else(|| anyhow::anyhow!("the recording was already deleted"))?);
    if !video.is_file() {
        anyhow::bail!("the recording is missing: {}", video.display());
    }
    if settings.player_name.trim().is_empty() {
        anyhow::bail!("set your Riot name in Settings, then retry");
    }
    let opts = RunOptions {
        player: settings.player_name.clone(), out: app.paths.analysis.join("matches"), models: app.paths.models.clone(),
        workers: 1, tools: settings.tools(),
    };
    let mut outcome = Err(anyhow::anyhow!("the analyser returned nothing"));
    runner::analyse_all(vec![video.clone()], &opts, |event| {
        outcome = match event {
            RunEvent::Done { result, .. } => clip_row(&result).map(|r| MatchResult {
                kills: r.kills, deaths: r.deaths, headshots: r.headshots, shots: r.shots, json: r.json,
            }),
            RunEvent::Failed { error, .. } => Err(anyhow::anyhow!(error)),
        };
    })?;
    let result = outcome?;
    let store = app.store();
    store.matches().analysed(id, &result)?;
    if !settings.recorder.keep_videos {
        remove_video(&video)?;
        store.matches().video_removed(id)?;
    }
    Ok(())
}

/// Deletes a recording (a file already gone counts as deleted).
pub fn remove_video(path: &Path) -> anyhow::Result<()> {
    match std::fs::remove_file(path) {
        Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(e.into()),
        _ => Ok(()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn removing_a_missing_video_is_fine() {
        let p = std::env::temp_dir().join(format!("aimcoach-rec-{}.mp4", std::process::id()));
        std::fs::write(&p, b"x").unwrap();
        remove_video(&p).unwrap();
        assert!(!p.exists());
        remove_video(&p).unwrap();
    }
}
