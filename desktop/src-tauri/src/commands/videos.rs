//! One video's report: its fights and the biggest mistakes, built from the analyser's stored result.
use analyzer::clip::ClipResult;
use coach::video::{self, ShotSample, Timeline, VideoReport};
use tauri::State as Tauri;

use crate::error::CmdResult;
use crate::state::AppState;

#[tauri::command]
pub fn video_report(app: Tauri<AppState>, key: String) -> CmdResult<VideoReport> {
    let json = app.store().clips().json(&key)?.ok_or_else(|| anyhow::anyhow!("no analysed video {key:?}"))?;
    let result: ClipResult = serde_json::from_str(&json).map_err(anyhow::Error::from)?;
    Ok(video::report(&timeline(&result)))
}

/// The analyser's result as the coach's timeline.
fn timeline(r: &ClipResult) -> Timeline {
    Timeline {
        duration: r.duration,
        kills: r.kills.iter().map(|k| (k.t, k.headshot)).collect(),
        deaths: r.deaths.iter().map(|d| d.t).collect(),
        shots: r.shots.iter().map(|s| ShotSample { t: s.t, count: s.count, firing_err: s.firing_err, movement_err: s.movement_err }).collect(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn maps_the_analyser_result() {
        let r: ClipResult = serde_json::from_str(r#"{"file":"a.mp4","duration":12.0,"kills":[{"t":2.0,"victim":"x","headshot":true}],
            "deaths":[{"t":9.0,"killer":null}],"shots":[{"t":1.5,"count":3,"firing_err":0.4,"movement_err":2.0}]}"#).unwrap();
        let report = video::report(&timeline(&r));
        assert_eq!((report.kills, report.headshots, report.deaths, report.shots), (1, 1, 1, 3));
        assert_eq!(report.fights.len(), 2);
    }
}
