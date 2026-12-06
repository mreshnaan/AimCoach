//! Coach screen: aim score, rank, mistakes, weakest skills; the Valorant match stats form.
use coach::data::RANKS;
use coach::diagnose::{diagnose, weakest, Mistake};
use coach::model::{AimTest, MatchStats};
use coach::{score, Skill, State};
use serde::Serialize;
use tauri::State as Tauri;

use crate::error::CmdResult;
use crate::state::AppState;

#[derive(Serialize, Debug, PartialEq)]
pub struct Rank {
    pub min: u32,
    pub name: &'static str,
    pub colour: &'static str,
}

impl From<(u32, &'static str, &'static str)> for Rank {
    fn from((min, name, colour): (u32, &'static str, &'static str)) -> Self {
        Rank { min, name, colour }
    }
}

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct CoachReport {
    pub sample: bool,
    pub test: Option<AimTest>,
    pub overall: u32,
    pub rank: Rank,
    pub next_rank: Option<Rank>,
    pub mistakes: Vec<Mistake>,
    pub weakest: [Skill; 2],
}

/// Pure: everything the Coach screen shows, from the player's data.
pub fn report(state: &State) -> CoachReport {
    let test = state.latest_test().cloned();
    let overall = test.as_ref().map_or(0, |t| score::overall(&t.skills));
    CoachReport {
        sample: state.sample,
        overall,
        rank: RANKS[score::rank_index(overall)].into(),
        next_rank: score::next_rank(overall).map(Rank::from),
        mistakes: diagnose(state),
        weakest: weakest(state),
        test,
    }
}

#[tauri::command]
pub fn coach_report(app: Tauri<AppState>) -> CmdResult<CoachReport> {
    Ok(report(&app.store().load_state()?))
}

#[tauri::command]
pub fn match_stats(app: Tauri<AppState>) -> CmdResult<MatchStats> {
    Ok(app.store().load_state()?.val)
}

#[tauri::command]
pub fn set_match_stats(app: Tauri<AppState>, stats: MatchStats) -> CmdResult<()> {
    Ok(app.store().settings().set_json(store::MATCH_STATS, &stats)?)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sample_report() {
        let r = report(&coach::sample::sample_state(chrono::NaiveDate::from_ymd_opt(2026, 12, 7).unwrap()));
        assert_eq!((r.overall, r.rank.name, r.next_rank.map(|n| n.min)), (541, "Gold", Some(600)));
        assert_eq!((r.mistakes.len(), r.weakest), (5, [Skill::Precision, Skill::Placement]));
    }

    #[test]
    fn empty_report() {
        let r = report(&State::default());
        assert_eq!((r.overall, r.rank.name, r.test.is_none(), r.mistakes.len()), (0, "Iron", true, 0));
    }
}
