//! Train screen: save a full assessment or a single drill run, and say how it went.
use coach::data::RANKS;
use coach::dates::day_key;
use coach::model::{AimTest, DrillRun, RawDrills};
use coach::score::{drill_score, overall, rank_index, skills_from_raw};
use coach::Skills;
use serde::Serialize;
use tauri::State as Tauri;

use super::coach::Rank;
use crate::error::CmdResult;
use crate::state::{today, AppState};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedTest {
    pub skills: Skills,
    pub overall: u32,
    pub rank: Rank,
    /// Aim score of the test before this one.
    pub previous: Option<u32>,
    /// All ranks, for colouring each skill.
    pub ranks: Vec<Rank>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedDrill {
    pub score: u32,
    pub rank: Rank,
    /// Best earlier score on this drill (0 = first run).
    pub best_before: u32,
}

fn rank(score: u32) -> Rank {
    RANKS[rank_index(score)].into()
}

/// Scores a full assessment and saves it.
#[tauri::command]
pub fn save_test(app: Tauri<AppState>, raw: RawDrills) -> CmdResult<SavedTest> {
    let skills = skills_from_raw(&raw);
    let store = app.store();
    let previous = store.tests().list()?.last().map(|t| overall(&t.skills));
    store.tests().add(&AimTest { d: day_key(today()), skills: skills.clone(), raw: Some(raw) })?;
    let score = overall(&skills);
    Ok(SavedTest { skills, overall: score, rank: rank(score), previous, ranks: RANKS.into_iter().map(Into::into).collect() })
}

/// Scores one drill run (`drill` = flick, precision, tracking or peek) and saves it.
#[tauri::command]
pub fn save_drill(app: Tauri<AppState>, drill: String, raw: RawDrills) -> CmdResult<SavedDrill> {
    let score = drill_score(&drill, &skills_from_raw(&raw));
    let store = app.store();
    let best_before = store.drills().list()?.iter().filter(|d| d.drill == drill).map(|d| d.score).max().unwrap_or(0);
    store.drills().add(&DrillRun { d: day_key(today()), drill, score })?;
    Ok(SavedDrill { score, rank: rank(score), best_before })
}
