//! The coach's judgement: the latest test's measurements, the match stats and the player's videos -> ranked
//! mistakes. `diagnose` is the test-based part (diagnose.js); `coach` adds everything else and works without a test.
mod flick;
mod matches;
mod peek;
mod videos;

use serde::{Deserialize, Serialize};

use crate::model::{Skill, Skills, State};
use crate::score;
use crate::text::pct;
use crate::video::VideoReport;

/// One thing holding the player back. `sev` orders the list (higher = fix first).
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Mistake {
    pub skill: Option<Skill>,
    pub sev: f64,
    pub title: String,
    pub saw: String,
    pub why: String,
    /// What the routine trains for it (a routine focus id), when it isn't just the skill.
    #[serde(skip)]
    pub focus: Option<&'static str>,
}

/// Collects mistakes; a weaker skill raises the severity of its mistakes.
pub(crate) struct Found<'a> {
    skills: &'a Skills,
    out: Vec<Mistake>,
}

impl Found<'_> {
    pub(crate) fn add(&mut self, skill: Skill, sev: f64, title: &str, saw: String, why: &str) {
        let level = self.skills.get(&skill).copied().unwrap_or(600) as f64;
        self.push(Some(skill), sev + (1000.0 - level) / 2000.0, title, saw, why);
    }

    pub(crate) fn push(&mut self, skill: Option<Skill>, sev: f64, title: &str, saw: String, why: &str) {
        self.out.push(Mistake { skill, sev, title: title.into(), saw, why: why.into(), focus: None });
    }

    /// Tags the last mistake added with its routine focus.
    pub(crate) fn focus(&mut self, id: &'static str) {
        if let Some(m) = self.out.last_mut() {
            m.focus = Some(id);
        }
    }
}

/// The two weakest skills of the latest test (ties keep the skill order).
pub fn weakest(state: &State) -> [Skill; 2] {
    let Some(t) = state.latest_test() else { return [Skill::Placement, Skill::Precision] };
    let mut all = Skill::ALL;
    all.sort_by_key(|k| score::skill(&t.skills, *k));
    [all[0], all[1]]
}

/// Mistakes, most important first. Empty before the first test.
pub fn diagnose(state: &State) -> Vec<Mistake> {
    let Some(test) = state.latest_test() else { return Vec::new() };
    let raw = test.raw.clone().unwrap_or_default();
    let mut found = Found { skills: &test.skills, out: Vec::new() };

    if let Some(f) = &raw.flick {
        flick::mistakes(f, &mut found);
    }
    if let Some(p) = raw.precision.filter(|p| p.acc < 0.65) {
        found.add(Skill::Precision, 0.7, "Small corrections are shaky",
                  format!("Precision accuracy {} on small targets.", pct(p.acc)),
                  "One-taps and long-range duels are decided by the last few pixels.");
    }
    if let Some(t) = raw.tracking.filter(|t| t.on < 0.5) {
        found.add(Skill::Tracking, 0.7, "You fall behind moving targets", format!("On target {} of the time.", pct(t.on)),
                  "Spraying at a strafing enemy needs your crosshair to follow, not chase.");
    }
    if let Some(k) = &raw.peek {
        peek::mistakes(k, &mut found);
    }
    matches::mistakes(&state.val, &mut found);
    matches::rank_gap(&state.val, score::overall(&test.skills), &mut found);

    let mut out = found.out;
    out.sort_by(|a, b| b.sev.total_cmp(&a.sev));
    out
}

/// Where Riot says the player's bullets landed, over their recent matches.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Hits {
    pub matches: usize,
    pub head: u32,
    pub body: u32,
    pub legs: u32,
}

/// Everything the coach looks at besides the player's saved state.
#[derive(Clone, Copy, Debug, Default)]
pub struct Evidence<'a> {
    /// All analysed videos (Outplayed clips and the app's recordings) as one report.
    pub videos: Option<&'a VideoReport>,
    /// Hit spread from the synced Riot matches.
    pub hits: Option<Hits>,
}

/// Every mistake the coach can find, most important first: from the aim test when there is one, the match
/// stats, the Riot hit spread and the analysed videos. Needs no test.
pub fn coach(state: &State, e: &Evidence) -> Vec<Mistake> {
    let none = Skills::new();
    let mut found = Found { skills: state.latest_test().map_or(&none, |t| &t.skills), out: diagnose(state) };
    if state.latest_test().is_none() {
        matches::mistakes(&state.val, &mut found);
    }
    if let Some(h) = e.hits {
        matches::hits(&h, &mut found);
    }
    if let Some(r) = e.videos {
        videos::mistakes(r, &mut found);
    }
    let mut out = found.out;
    out.sort_by(|a, b| b.sev.total_cmp(&a.sev));
    out
}
