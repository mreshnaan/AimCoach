//! One clip's analysis result: the JSON schema shared with the Python analyser and the app.
use serde::{Deserialize, Serialize};

use crate::readers::{DeathReport, FeedEntry};

/// A kill you made.
#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
pub struct Kill {
    pub t: f64,
    pub victim: String,
    #[serde(default)]
    pub headshot: bool,
}

/// A death. `headshot` is missing when only the death screen saw it.
#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
pub struct Death {
    pub t: f64,
    pub killer: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub headshot: Option<bool>,
}

/// Rounds fired between two magazine readings, with the Shooting Error at that moment.
#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
pub struct Shot {
    pub t: f64,
    pub count: i64,
    pub firing_err: Option<f64>,
    pub movement_err: Option<f64>,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
pub struct ClipResult {
    pub file: String,
    pub duration: f64,
    #[serde(default)]
    pub kills: Vec<Kill>,
    #[serde(default)]
    pub deaths: Vec<Death>,
    #[serde(default)]
    pub shots: Vec<Shot>,
    #[serde(default)]
    pub death_report: Option<DeathReport>,
    #[serde(default)]
    pub feed: Vec<FeedEntry>,
    #[serde(default)]
    pub ocr_calls: u32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub recorded_at: Option<String>,
}

impl ClipResult {
    pub fn shots_fired(&self) -> i64 {
        self.shots.iter().map(|s| s.count).sum()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_python_results_with_old_fields_missing() {
        let json = r#"{"file":"a.mp4","duration":10.0,"kills":[{"t":1.0,"victim":"x"}],"deaths":[{"t":2.0,"killer":null}],
            "shots":[{"t":3.0,"count":2,"firing_err":null,"movement_err":0.1}],"death_report":null,
            "feed":[{"t":1.0,"killer":"Eurus","victim":"x"}],"ocr_calls":5}"#;
        let r: ClipResult = serde_json::from_str(json).unwrap();
        assert_eq!((r.kills.len(), r.shots_fired(), r.feed[0].killer_team), (1, 2, None));
        assert!(!serde_json::to_string(&r).unwrap().contains("recorded_at"));
    }
}
