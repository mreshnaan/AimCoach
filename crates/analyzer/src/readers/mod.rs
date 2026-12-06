//! Turn OCR text from each HUD region into values (port of readers.py). Pure functions.
mod feed;
mod names;
mod numbers;
mod report;

use serde::{Deserialize, Serialize};

pub use feed::{killfeed, merge_feed, REPEAT_S};
pub use names::{agent_name, is_name, same_name, AGENTS};
pub use numbers::{degrees, magazine, MAX_DEGREES};
pub use report::death_report;

/// One word read by OCR, with its centre in the crop's pixels.
#[derive(Clone, Debug, PartialEq)]
pub struct OcrItem {
    pub text: String,
    pub x: f64,
    pub y: f64,
    pub conf: f64,
}

/// Kill feed bar colour: your team (teal) or the enemy team (red).
#[derive(Serialize, Deserialize, Clone, Copy, PartialEq, Eq, Debug)]
#[serde(rename_all = "lowercase")]
pub enum Team {
    Ally,
    Enemy,
}

/// One kill feed line. Older results lack the team, headshot and confidence fields.
#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
pub struct FeedEntry {
    #[serde(default)]
    pub t: f64,
    pub killer: String,
    pub victim: String,
    #[serde(default)]
    pub killer_team: Option<Team>,
    #[serde(default)]
    pub victim_team: Option<Team>,
    #[serde(default)]
    pub headshot: bool,
    #[serde(default)]
    pub conf: f64,
}

/// One row of the death screen's combat report.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Opponent {
    pub name: String,
    pub dealt: Option<i64>,
    pub taken: Option<i64>,
    pub you_killed: bool,
    pub killed_you: bool,
}

/// The death screen: who killed you, and the damage exchanged with each opponent.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct DeathReport {
    pub t: f64,
    pub killer_agent: Option<String>,
    pub killer: Option<String>,
    pub opponents: Vec<Opponent>,
}
