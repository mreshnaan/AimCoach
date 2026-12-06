//! config.json at the repo root (shared with the recorder): player name, Outplayed folder, FFmpeg path.
use std::path::{Path, PathBuf};

use anyhow::{bail, Context, Result};
use serde::Deserialize;

use crate::video::Tools;

#[derive(Deserialize, Debug, Clone, Default)]
pub struct Config {
    pub player_name: Option<String>,
    #[serde(default)]
    pub outplayed_dir: String,
    pub ffmpeg: Option<String>,
}

impl Config {
    pub fn load(root: &Path) -> Result<Config> {
        let p = root.join("config.json");
        let text = std::fs::read_to_string(&p).with_context(|| format!("read {}", p.display()))?;
        Ok(serde_json::from_str(&text)?)
    }

    /// FFmpeg from the config (ffprobe next to it), else both from PATH.
    pub fn tools(&self) -> Tools {
        match &self.ffmpeg {
            Some(f) => {
                let ffmpeg = PathBuf::from(expand_vars(f));
                let ext = ffmpeg.extension().map(|e| format!(".{}", e.to_string_lossy())).unwrap_or_default();
                let ffprobe = ffmpeg.with_file_name(format!("ffprobe{ext}"));
                Tools { ffmpeg, ffprobe }
            }
            None => Tools { ffmpeg: "ffmpeg".into(), ffprobe: "ffprobe".into() },
        }
    }
}

/// The nearest folder at or above `start` that holds config.json.
pub fn find_root(start: &Path) -> Result<PathBuf> {
    let mut dir = Some(start);
    while let Some(d) = dir {
        if d.join("config.json").is_file() {
            return Ok(d.to_path_buf());
        }
        dir = d.parent();
    }
    bail!("config.json not found at or above {}", start.display())
}

/// Windows-style %NAME% expansion; unknown names stay as written (like os.path.expandvars).
pub fn expand_vars(s: &str) -> String {
    let mut out = String::new();
    let mut rest = s;
    while let Some(a) = rest.find('%') {
        out.push_str(&rest[..a]);
        let after = &rest[a + 1..];
        match after.find('%') {
            Some(b) => match std::env::var(&after[..b]) {
                Ok(v) => { out.push_str(&v); rest = &after[b + 1..]; }
                Err(_) => { out.push('%'); rest = after; }
            },
            None => { out.push_str(&rest[a..]); rest = ""; }
        }
    }
    out.push_str(rest);
    out
}
