//! Plan screen: the day's session with its ticked blocks, the week strip and the 28-day streak. Without an aim
//! test the session is the routine built from the mistakes in the player's videos and match stats.
use chrono::NaiveDate;
use coach::dates::{add_days, day_key, weekday};
use coach::diagnose::{coach, Mistake};
use coach::plan::{current_streak, training_days, DayPlan};
use coach::routine::routine;
use coach::State;
use serde::Serialize;
use tauri::State as Tauri;

use super::parse_date;
use crate::error::CmdResult;
use crate::evidence::Gathered;
use crate::state::{today, AppState};

const STREAK_DAYS: i64 = 28;

#[derive(Serialize)]
pub struct PlanDay {
    pub date: String,
    pub plan: DayPlan,
    pub done: Vec<String>,
}

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct WeekDay {
    pub date: String,
    pub focus: String,
    pub trained: bool,
}

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Streak {
    /// Blocks done per day, oldest first, ending today.
    pub days: Vec<(String, usize)>,
    pub training_days: usize,
    pub current: u32,
}

fn blocks_done(state: &State, key: &str) -> usize {
    state.done.get(key).map_or(0, Vec::len)
}

/// Pure: Monday..Sunday of the week holding `date`.
pub fn week(state: &State, mistakes: &[Mistake], date: NaiveDate) -> Vec<WeekDay> {
    let monday = add_days(date, -(weekday(date) as i64));
    (0..7).map(|i| {
        let d = add_days(monday, i);
        let date = day_key(d);
        WeekDay { focus: routine(state, mistakes, d).focus, trained: blocks_done(state, &date) > 0, date }
    }).collect()
}

/// Pure: the streak grid and counts up to `today`.
pub fn streak(state: &State, today: NaiveDate) -> Streak {
    let days = (0..STREAK_DAYS).map(|i| {
        let key = day_key(add_days(today, i - STREAK_DAYS + 1));
        let n = blocks_done(state, &key);
        (key, n)
    }).collect();
    Streak { days, training_days: training_days(state, today, STREAK_DAYS), current: current_streak(state, today) }
}

/// The player's data and every mistake the coach finds in it (videos and Riot matches included).
fn state_and_mistakes(app: &AppState) -> anyhow::Result<(State, Vec<Mistake>)> {
    let store = app.store();
    let state = store.load_state()?;
    let mistakes = coach(&state, &Gathered::load(&store)?.evidence());
    Ok((state, mistakes))
}

#[tauri::command]
pub fn plan_day(app: Tauri<AppState>, date: String) -> CmdResult<PlanDay> {
    let d = parse_date(&date)?;
    let (state, mistakes) = state_and_mistakes(&app)?;
    let done = state.done.get(&date).cloned().unwrap_or_default();
    Ok(PlanDay { plan: routine(&state, &mistakes, d), done, date })
}

#[tauri::command]
pub fn plan_week(app: Tauri<AppState>, date: String) -> CmdResult<Vec<WeekDay>> {
    let (state, mistakes) = state_and_mistakes(&app)?;
    Ok(week(&state, &mistakes, parse_date(&date)?))
}

#[tauri::command]
pub fn plan_streak(app: Tauri<AppState>) -> CmdResult<Streak> {
    Ok(streak(&app.store().load_state()?, today()))
}

#[tauri::command]
pub fn set_done(app: Tauri<AppState>, date: String, block_id: String, done: bool) -> CmdResult<()> {
    parse_date(&date)?;
    Ok(app.store().done().set(&date, &block_id, done)?)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn day(s: &str) -> NaiveDate {
        coach::dates::parse_day(s).unwrap()
    }

    #[test]
    fn week_runs_monday_to_sunday() {
        let state = coach::sample::sample_state(day("2026-12-07"));
        let w = week(&state, &[], day("2026-12-03")); // a Thursday
        assert_eq!((w[0].date.as_str(), w[6].date.as_str()), ("2026-11-30", "2026-12-06"));
        assert_eq!((w[6].focus.as_str(), w[0].trained), ("Re-test", true));
    }

    #[test]
    fn streak_grid_ends_today() {
        let state = coach::sample::sample_state(day("2026-12-07"));
        let s = streak(&state, day("2026-12-07"));
        assert_eq!((s.days.len(), s.days[27].0.as_str(), s.days[26].1), (28, "2026-12-07", 3));
        assert_eq!((s.training_days, s.current), (13, 1));
    }
}
