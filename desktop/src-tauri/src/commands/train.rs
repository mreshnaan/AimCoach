//! Train screen: save a full assessment or a single drill run.
use coach::dates::day_key;
use coach::model::{AimTest, DrillRun, RawDrills};
use coach::score::{drill_score, skills_from_raw};
use coach::State;
use store::Store;
use tauri::State as Tauri;

use crate::error::CmdResult;
use crate::state::{today, AppState};

/// The sample player is replaced by the player's own data on their first save. Match stats the player
/// typed in while the sample was shown are kept; the sample's own stats are not.
pub(crate) fn leave_sample(store: &mut Store) -> anyhow::Result<()> {
    let state = store.load_state()?;
    if state.sample {
        let sample_stats = coach::sample::sample_state(today()).val;
        let val = if state.val == sample_stats { Default::default() } else { state.val };
        store.replace_state(&State { val, ..State::default() })?;
    }
    Ok(())
}

/// Scores a full assessment, saves it and returns it.
#[tauri::command]
pub fn save_test(app: Tauri<AppState>, raw: RawDrills) -> CmdResult<AimTest> {
    let test = AimTest { d: day_key(today()), skills: skills_from_raw(&raw), raw: Some(raw) };
    let mut store = app.store();
    leave_sample(&mut store)?;
    store.tests().add(&test)?;
    Ok(test)
}

/// Scores one drill run (`drill` = flick, precision, tracking or peek), saves it and returns the score.
#[tauri::command]
pub fn save_drill(app: Tauri<AppState>, drill: String, raw: RawDrills) -> CmdResult<u32> {
    let score = drill_score(&drill, &skills_from_raw(&raw));
    let mut store = app.store();
    leave_sample(&mut store)?;
    store.drills().add(&DrillRun { d: day_key(today()), drill, score })?;
    Ok(score)
}
