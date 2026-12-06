//! The app's own settings (player name, clip source and folders, FFmpeg, recorder), stored in the database.
use analyzer::config::{expand_vars, find_root, Config};
use analyzer::video::Tools;
use serde::{Deserialize, Serialize};
use store::Store;

const KEY: &str = "app";
const DEFAULT_OUTPLAYED: &str = r"%USERPROFILE%\Videos\Overwolf\Outplayed";
const DEFAULT_RECORDINGS: &str = r"%USERPROFILE%\Videos\Aim Coach";

/// Where clips come from: Outplayed's folder, or the app's own full-match recorder. Only one runs.
#[derive(Serialize, Deserialize, Clone, Copy, Debug, Default, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum ClipSource {
    #[default]
    Outplayed,
    Recorder,
}

/// Built-in recorder options.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct RecorderSettings {
    /// Folder for match videos while they wait for analysis.
    pub dir: String,
    /// Monitor index for FFmpeg's ddagrab (0 = main).
    pub monitor: u32,
    /// 30 is plenty: the analyser reads 10 frames a second.
    pub fps: u32,
    /// FFmpeg H.264 encoder: h264_nvenc (NVIDIA), h264_amf (AMD), h264_qsv (Intel) or libx264 (CPU).
    pub encoder: String,
    /// Keep videos after analysis (off: deleted to save disk space).
    pub keep_videos: bool,
}

impl Default for RecorderSettings {
    fn default() -> Self {
        RecorderSettings { dir: DEFAULT_RECORDINGS.into(), monitor: 0, fps: 30, encoder: "h264_nvenc".into(), keep_videos: false }
    }
}

impl RecorderSettings {
    pub fn dir(&self) -> std::path::PathBuf {
        expand_vars(if self.dir.trim().is_empty() { DEFAULT_RECORDINGS } else { &self.dir }).into()
    }
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct AppSettings {
    pub player_name: String,
    pub outplayed_dir: String,
    /// Path to ffmpeg.exe; empty = from PATH.
    pub ffmpeg: String,
    pub clip_source: ClipSource,
    pub recorder: RecorderSettings,
}

impl Default for AppSettings {
    fn default() -> Self {
        AppSettings {
            player_name: String::new(), outplayed_dir: DEFAULT_OUTPLAYED.into(), ffmpeg: String::new(),
            clip_source: ClipSource::default(), recorder: RecorderSettings::default(),
        }
    }
}

impl AppSettings {
    /// Saved settings, else the repo's config.json (development), else defaults.
    pub fn load(store: &Store) -> anyhow::Result<AppSettings> {
        if let Some(s) = store.settings().get_json(KEY)? {
            return Ok(s);
        }
        Ok(from_config().unwrap_or_default())
    }

    pub fn save(&self, store: &Store) -> anyhow::Result<()> {
        store.settings().set_json(KEY, self)
    }

    pub fn config(&self) -> Config {
        Config {
            player_name: Some(self.player_name.clone()).filter(|s| !s.is_empty()),
            outplayed_dir: self.outplayed_dir.clone(),
            ffmpeg: Some(self.ffmpeg.clone()).filter(|s| !s.is_empty()),
        }
    }

    pub fn tools(&self) -> Tools {
        self.config().tools()
    }

    pub fn clip_dir(&self) -> std::path::PathBuf {
        expand_vars(&self.outplayed_dir).into()
    }
}

fn from_config() -> Option<AppSettings> {
    let cwd = std::env::current_dir().ok()?;
    let c = Config::load(&find_root(&cwd).ok()?).ok()?;
    Some(AppSettings {
        player_name: c.player_name.unwrap_or_default(),
        outplayed_dir: if c.outplayed_dir.is_empty() { DEFAULT_OUTPLAYED.into() } else { c.outplayed_dir },
        ffmpeg: c.ffmpeg.unwrap_or_default(),
        ..AppSettings::default()
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn settings_saved_before_the_recorder_still_load() {
        let s: AppSettings = serde_json::from_str(r#"{"playerName":"Eurus","outplayedDir":"x","ffmpeg":""}"#).unwrap();
        assert_eq!((s.player_name.as_str(), s.clip_source), ("Eurus", ClipSource::Outplayed));
        assert_eq!(s.recorder, RecorderSettings::default());
        assert!(!s.recorder.keep_videos);
    }
}
