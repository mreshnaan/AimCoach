//! Train screen: save a full assessment or a single drill run.
use coach::dates::day_key;
use coach::model::{AimTest, DrillRun, MatchStats, RawDrills};
use coach::score::{drill_score, skills_from_raw};
use coach::State;
use store::Store;
use tauri::State as Tauri;

use crate::error::CmdResult;
use crate::state::{today, AppState};

/// The sample player is replaced by the player's own data on their first save. Match stats fields the
/// player changed while the sample was shown are kept; fields still holding the sample's values are not.
pub(crate) fn leave_sample(store: &mut Store) -> anyhow::Result<()> {
    let state = store.load_state()?;
    if state.sample {
        let val = own_fields(state.val, &coach::sample::sample_state(today()).val);
        store.replace_state(&State { val, ..State::default() })?;
    }
    Ok(())
}

fn own_fields(v: MatchStats, sample: &MatchStats) -> MatchStats {
    let num = |a: Option<f64>, b: Option<f64>| a.filter(|_| a != b);
    MatchStats {
        rank: v.rank.filter(|r| Some(r) != sample.rank.as_ref()),
        hs: num(v.hs, sample.hs),
        adr: num(v.adr, sample.adr),
        kd: num(v.kd, sample.kd),
        dpi: num(v.dpi, sample.dpi),
        sens: num(v.sens, sample.sens),
    }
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_only_fields_the_player_changed() {
        let sample = coach::sample::sample_state(today()).val;
        let typed = MatchStats { rank: Some("Bronze".into()), hs: Some(11.18), kd: Some(0.73), ..sample.clone() };
        let kept = own_fields(typed, &sample);
        assert_eq!((kept.rank.as_deref(), kept.hs, kept.kd), (Some("Bronze"), Some(11.18), Some(0.73)));
        assert_eq!((kept.adr, kept.dpi, kept.sens), (None, None, None));
    }
}
