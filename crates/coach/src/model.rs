//! The player's data, with the same field names as the browser app's saved state (`aimcoach.v1`), so that
//! state can be imported as-is.
use std::collections::BTreeMap;

use serde::{Deserialize, Deserializer, Serialize};

/// The five aim skills, each scored 0..1000.
#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash)]
#[serde(rename_all = "lowercase")]
pub enum Skill {
    Flick,
    Precision,
    Tracking,
    Reaction,
    Placement,
}

pub type Skills = BTreeMap<Skill, u32>;

/// Flick and precision drill measurements.
#[derive(Serialize, Deserialize, Clone, Copy, Debug, Default, PartialEq)]
pub struct ClickStats {
    pub acc: f64,
    pub t: f64,
    #[serde(default)]
    pub sd: f64,
    #[serde(default)]
    pub over: u32,
    #[serde(default)]
    pub under: u32,
    #[serde(default)]
    pub hits: u32,
    #[serde(default)]
    pub shots: u32,
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, Default, PartialEq)]
pub struct TrackStats {
    pub on: f64,
}

/// Peek drill: reaction time, headshot share, crosshair offset from head height (+ = below).
#[derive(Serialize, Deserialize, Clone, Copy, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct PeekStats {
    pub rt: f64,
    pub head: f64,
    pub off_n: f64,
    pub off_abs: f64,
    #[serde(default)]
    pub hits: u32,
    #[serde(default)]
    pub peeks: u32,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
pub struct RawDrills {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub flick: Option<ClickStats>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub precision: Option<ClickStats>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tracking: Option<TrackStats>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub peek: Option<PeekStats>,
}

/// A full assessment on day `d` (YYYY-MM-DD).
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct AimTest {
    pub d: String,
    pub skills: Skills,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub raw: Option<RawDrills>,
}

/// One drill run outside a full assessment.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct DrillRun {
    pub d: String,
    pub drill: String,
    pub score: u32,
}

/// One Aim Lab result the player logged.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct AimlabLog {
    pub d: String,
    pub task: String,
    pub score: u32,
}

/// Valorant numbers the player typed in. The browser app saved empty fields as "".
#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
pub struct MatchStats {
    #[serde(default, deserialize_with = "opt_text")]
    pub rank: Option<String>,
    #[serde(default, deserialize_with = "opt_num")]
    pub hs: Option<f64>,
    #[serde(default, deserialize_with = "opt_num")]
    pub adr: Option<f64>,
    #[serde(default, deserialize_with = "opt_num")]
    pub kd: Option<f64>,
    #[serde(default, deserialize_with = "opt_num")]
    pub dpi: Option<f64>,
    #[serde(default, deserialize_with = "opt_num")]
    pub sens: Option<f64>,
}

impl MatchStats {
    /// eDPI = DPI x in-game sensitivity, when both are known.
    pub fn edpi(&self) -> Option<f64> {
        Some(self.dpi? * self.sens?).filter(|e| *e > 0.0)
    }
}

/// Everything the coach needs about one player.
#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
pub struct State {
    #[serde(default)]
    pub sample: bool,
    #[serde(default)]
    pub tests: Vec<AimTest>,
    #[serde(default)]
    pub drills: Vec<DrillRun>,
    #[serde(default)]
    pub logs: Vec<AimlabLog>,
    #[serde(default)]
    pub val: MatchStats,
    /// Day key -> ids of the plan blocks done that day.
    #[serde(default)]
    pub done: BTreeMap<String, Vec<String>>,
}

impl State {
    pub fn latest_test(&self) -> Option<&AimTest> {
        self.tests.last()
    }

    /// Best logged Aim Lab score for a task, or 0.
    pub fn best_log(&self, task: &str) -> u32 {
        self.logs.iter().filter(|l| l.task == task).map(|l| l.score).max().unwrap_or(0)
    }
}

fn opt_num<'de, D: Deserializer<'de>>(d: D) -> Result<Option<f64>, D::Error> {
    #[derive(Deserialize)]
    #[serde(untagged)]
    enum NumOrText {
        Num(f64),
        Text(String),
    }
    Ok(match Option::<NumOrText>::deserialize(d)? {
        Some(NumOrText::Num(n)) => Some(n),
        Some(NumOrText::Text(s)) => s.trim().parse().ok(),
        None => None,
    })
}

fn opt_text<'de, D: Deserializer<'de>>(d: D) -> Result<Option<String>, D::Error> {
    Ok(Option::<String>::deserialize(d)?.filter(|s| !s.trim().is_empty()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_browser_state_with_empty_fields() {
        let s: State = serde_json::from_str(r#"{"v":1,"sample":false,"upd":5,"tests":[],"drills":[],"logs":[
            {"d":"2026-12-01","task":"Gridshot","score":70000}],"val":{"rank":"","hs":"","dpi":800,"sens":"0.5"},
            "done":{"2026-12-01":["w1"]}}"#).unwrap();
        assert_eq!((s.val.rank.clone(), s.val.hs, s.val.edpi()), (None, None, Some(400.0)));
        assert_eq!(s.best_log("Gridshot"), 70000);
        assert_eq!(s.done["2026-12-01"], vec!["w1"]);
    }
}
