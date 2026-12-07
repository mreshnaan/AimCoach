//! The daily session built from the two weakest skills, plus the training streak (plan.js, without the HTML).
use chrono::NaiveDate;
use serde::{Deserialize, Serialize};

use crate::data::{drill_name, library};
use crate::dates::{add_days, day_key, parse_day, weekday};
use crate::diagnose::weakest;
use crate::model::{Skill, State};
use crate::score::{drill_score, js_round, next_rank};
use crate::text::thousands;

/// Next Aim Lab target = best + 5%.
const AIMLAB_STEP: f64 = 1.05;

/// Where a block is played: our drills, Aim Lab or Valorant.
#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
pub enum Source {
    #[serde(rename = "ac")]
    AimCoach,
    #[serde(rename = "al")]
    AimLab,
    #[serde(rename = "va")]
    Valorant,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Block {
    pub id: String,
    pub src: Source,
    pub name: String,
    pub mins: u32,
    pub note: String,
    pub target: String,
    /// The range task the block opens, when it isn't one of the coach drills.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub task: Option<String>,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct DayPlan {
    pub title: String,
    pub focus: String,
    pub blocks: Vec<Block>,
}

fn drill_target(state: &State, drill: &str) -> String {
    let score = state.latest_test().map(|t| drill_score(drill, &t.skills)).unwrap_or(0);
    match next_rank(score) {
        Some((min, name, _)) => format!("Score {min}+ for {name}"),
        None => "Hold Radiant".into(),
    }
}

fn aimlab_target(state: &State, task: &str) -> String {
    match state.best_log(task) {
        0 => "Log a run to set your target".into(),
        best => format!("Target {} (best {})", thousands(js_round(best as f64 * AIMLAB_STEP) as u64), thousands(best as u64)),
    }
}

/// The session for a date. Mon/Wed/Fri: weakest skill, Tue/Thu: second weakest, Sat: mixed, Sun: re-test.
pub fn plan_for(state: &State, date: NaiveDate) -> DayPlan {
    let [a, b] = weakest(state);
    let day = weekday(date) as usize;
    let mut blocks = Vec::new();
    let mut add = |id: &str, src, name: &str, mins, note: String, target: String| {
        blocks.push(Block { id: id.into(), src, name: name.into(), mins, note, target, task: None });
    };

    if day == 6 {
        add("r1", Source::AimCoach, "Full assessment", 2, "Re-test to see this week\u{2019}s progress.".into(),
            "Beat last week\u{2019}s aim score".into());
        add("r2", Source::Valorant, "Rest", 0,
            "No more aim work today. Play normally and notice your crosshair height.".into(), String::new());
        return DayPlan { title: "Re-test day".into(), focus: "Re-test".into(), blocks };
    }

    let focus = if day == 1 || day == 3 { b } else { a };
    let other = if focus == a { b } else { a };
    let (f, o) = (library(focus), library(other));
    let task = f.aimlab[day % f.aimlab.len()];

    add("w1", Source::AimLab, "Gridshot", 2, "One run. Smooth and controlled, not fast.".into(), aimlab_target(state, "Gridshot"));
    add("w2", Source::AimCoach, drill_name("flick"), 1, "One run to wake your hands up.".into(), drill_target(state, "flick"));
    add("a1", Source::AimCoach, drill_name(f.drill), 2, format!("Two runs. {}", f.cue), drill_target(state, f.drill));
    add("a2", Source::AimLab, task, 5, "Two runs. Accuracy first, then speed.".into(), aimlab_target(state, task));
    add("b1", Source::AimLab, o.aimlab[0], 3, "One run to keep your other weakness moving.".into(),
        aimlab_target(state, o.aimlab[0]));
    if day == 5 {
        add("v1", Source::Valorant, "Deathmatch", 10,
            format!("One full Deathmatch. Only think about this: {}", library(Skill::Placement).cue), String::new());
        return DayPlan { title: "Mixed day".into(), focus: "Mixed".into(), blocks };
    }
    add("v1", Source::Valorant, "Valorant practice", 8, f.valorant.into(), String::new());
    DayPlan { title: format!("Focus: {}", focus.name()), focus: focus.name().into(), blocks }
}

fn trained(state: &State, day: NaiveDate) -> bool {
    state.done.get(&day_key(day)).is_some_and(|ids| !ids.is_empty())
}

/// Days in a row with at least one block done, ending today (today may still be open).
pub fn current_streak(state: &State, today: NaiveDate) -> u32 {
    let mut n = 0;
    for i in 0..365 {
        if trained(state, add_days(today, -i)) {
            n += 1;
        } else if i > 0 {
            break;
        }
    }
    n
}

/// Days with at least one block done in the last `days` days (today included).
pub fn training_days(state: &State, today: NaiveDate, days: i64) -> usize {
    let first = add_days(today, 1 - days);
    state.done.iter()
        .filter(|(k, ids)| !ids.is_empty() && parse_day(k).is_some_and(|d| d >= first))
        .count()
}
