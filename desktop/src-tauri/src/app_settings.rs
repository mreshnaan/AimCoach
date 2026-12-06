//! The app's own settings (player name, clip folder, FFmpeg), stored in the database.
use analyzer::config::{expand_vars, find_root, Config};
use analyzer::video::Tools;
use serde::{Deserialize, Serialize};
use store::Store;

const KEY: &str = "app";
const DEFAULT_OUTPLAYED: &str = r"%USERPROFILE%\Videos\Overwolf\Outplayed";

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    pub player_name: String,
    pub outplayed_dir: String,
    /// Path to ffmpeg.exe; empty = from PATH.
    pub ffmpeg: String,
}

impl Default for AppSettings {
    fn default() -> Self {
        AppSettings { player_name: String::new(), outplayed_dir: DEFAULT_OUTPLAYED.into(), ffmpeg: String::new() }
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
    })
}
