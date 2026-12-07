//! Coach screen: aim score, rank, mistakes, weakest skills; the Valorant match stats form.
use std::collections::BTreeMap;

use coach::data::{drill_name, library, RANKS};
use coach::diagnose::{coach as find_mistakes, weakest, Evidence, Mistake};
use coach::model::{AimTest, MatchStats};
use coach::{score, Skill, State};
use serde::Serialize;
use tauri::State as Tauri;

use crate::error::CmdResult;
use crate::evidence::Gathered;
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

/// What fixes a skill, for the mistake cards.
#[derive(Serialize, Debug, PartialEq)]
pub struct Fix {
    pub drill: &'static str,
    pub aimlab: &'static [&'static str],
    pub valorant: &'static str,
    pub cue: &'static str,
}

fn fixes() -> BTreeMap<Skill, Fix> {
    Skill::ALL.into_iter().map(|k| {
        let l = library(k);
        (k, Fix { drill: drill_name(l.drill), aimlab: l.aimlab, valorant: l.valorant, cue: l.cue })
    }).collect()
}

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct CoachReport {
    pub test: Option<AimTest>,
    pub overall: u32,
    pub rank: Rank,
    pub next_rank: Option<Rank>,
    pub mistakes: Vec<Mistake>,
    pub weakest: [Skill; 2],
    /// All aim ranks, lowest first (for skill colours and the rank picker).
    pub ranks: Vec<Rank>,
    pub fixes: BTreeMap<Skill, Fix>,
    /// Fights in the analysed videos the mistakes were drawn from (0 = no videos).
    pub video_fights: usize,
}

/// Pure: everything the Coach screen shows, from the player's data and their videos (all clips as one report).
pub fn report(state: &State, e: &Evidence) -> CoachReport {
    let test = state.latest_test().cloned();
    let overall = test.as_ref().map_or(0, |t| score::overall(&t.skills));
    CoachReport {
        overall,
        rank: RANKS[score::rank_index(overall)].into(),
        next_rank: score::next_rank(overall).map(Rank::from),
        mistakes: find_mistakes(state, e),
        video_fights: e.videos.map_or(0, |v| v.fights.len()),
        weakest: weakest(state),
        ranks: RANKS.into_iter().map(Rank::from).collect(),
        fixes: fixes(),
        test,
    }
}

#[tauri::command]
pub fn coach_report(app: Tauri<AppState>) -> CmdResult<CoachReport> {
    let store = app.store();
    Ok(report(&store.load_state()?, &Gathered::load(&store)?.evidence()))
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
        let r = report(&coach::sample::sample_state(chrono::NaiveDate::from_ymd_opt(2026, 12, 7).unwrap()), &Evidence::default());
        assert_eq!((r.overall, r.rank.name, r.next_rank.map(|n| n.min)), (541, "Gold", Some(600)));
        assert_eq!((r.mistakes.len(), r.weakest), (5, [Skill::Precision, Skill::Placement]));
        assert_eq!((r.ranks.len(), r.fixes[&Skill::Reaction].drill), (9, "Peek drill"));
    }

    #[test]
    fn empty_report() {
        let r = report(&State::default(), &Evidence::default());
        assert_eq!((r.overall, r.rank.name, r.test.is_none(), r.mistakes.len()), (0, "Iron", true, 0));
    }
}
