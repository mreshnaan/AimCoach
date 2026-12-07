//! The daily routine from every mistake the coach found (aim test, match stats, Riot hits, videos): each of the top
//! mistakes gets a range drill with one cue and an Aim Lab task, after a short warm-up; the most important one also
//! gets Valorant practice, and the day ends in Deathmatch with its cue. Range and Aim Lab blocks show how that
//! practice is going. With a test, Sunday starts with a re-test. With nothing found, the test-based plan is used.
use chrono::NaiveDate;

use crate::data::library;
use crate::dates::weekday;
use crate::diagnose::Mistake;
use crate::model::{Skill, State};
use crate::plan::{plan_for, Block, DayPlan, Source};
use crate::practice::{progress, range_log, summary};

/// How one mistake is trained.
struct Practice {
    /// Range task id, and its name.
    task: &'static str,
    name: &'static str,
    cue: &'static str,
    aimlab: &'static str,
    valorant: &'static str,
}

const MAX_FOCUS: usize = 3;
const DRILL_MINS: u32 = 6;
const AIMLAB_MINS: u32 = 4;

fn practice(focus: &str) -> Option<Practice> {
    let p = |task, name, cue, aimlab, valorant| Some(Practice { task, name, cue, aimlab, valorant });
    match focus {
        "duels" => p("trades-live", "Trade Swings: Live", "One enemy at a time: win the fight, then reposition or fall back.",
            "Reflexshot", "Deathmatch: take only one-on-one fights and move to a new angle after every kill."),
        "bullets" => p("once", "Miss and Gone", "Settle on the head, then click. Don't fire while you're still correcting.",
            "Microshot", "Range: bots on hard, one tap to the head each, then reset."),
        "headshots" => p("clear", "Clear the Angles", "Crosshair at head height, on the edge of every corner, before anyone appears.",
            "Sixshot", "Custom game: walk each site with your crosshair at head height on every corner."),
        "moving" => p("bots", "Bot Strafe", "Stop, then shoot: tap the opposite key, click, move again.",
            "Strafetrack", "Range: strafe left and right, counter-strafe and shoot the bot, again and again."),
        "spray" => p("spray", "Spray Control", "Burst 2 to 4 bullets and reset; if you spray, pull down against the recoil.",
            "Gridshot", "Range: spray the wall from 10 m and keep it inside a fist-sized circle."),
        "caught" => p("clear-live", "Clear the Angles: Live", "Clear one angle at a time with your crosshair already where a head would be.",
            "Detection", "Custom game: walk each site and pre-aim every common angle."),
        _ => None,
    }
}

/// A coach drill for a skill (test-style mistakes and anything without its own practice).
fn skill_practice(skill: Skill) -> Practice {
    let l = library(skill);
    let (task, name) = match l.drill {
        "flick" => ("center", "Center Flick"),
        "precision" => ("micro", "Micro Flick"),
        "tracking" => ("strafe", "Strafe Track"),
        _ => ("peek", "Peek"),
    };
    Practice { task, name, cue: l.cue, aimlab: l.aimlab[0], valorant: l.valorant }
}

/// Today's routine from `mistakes` (most important first); the test-based plan when there are none.
pub fn routine(state: &State, mistakes: &[Mistake], date: NaiveDate) -> DayPlan {
    if mistakes.is_empty() {
        return plan_for(state, date);
    }
    let mut blocks = Vec::new();
    // range and Aim Lab blocks show how the practice is going (from the score log)
    let mut add = |id: String, src, name: &str, mins, note: String, task: Option<&str>| {
        let target = match src {
            Source::AimCoach => summary(progress(state, &range_log(name))),
            Source::AimLab => summary(progress(state, name)),
            Source::Valorant => String::new(),
        };
        blocks.push(Block { id, src, name: name.into(), mins, note, target, task: task.map(Into::into) });
    };
    if state.latest_test().is_some() && weekday(date) == 6 {
        add("r1".into(), Source::AimCoach, "Full assessment", 2, "Weekly re-test: see what this week's practice changed.".into(), None);
    }
    add("w1".into(), Source::AimCoach, "Grid Flick", 3, "Warm-up: one run, smooth before fast.".into(), Some("grid"));

    let mut seen = Vec::new();
    let mut first_cue = None;
    for m in mistakes {
        if seen.len() == MAX_FOCUS {
            break;
        }
        if m.focus == Some("sens") {
            add(format!("s{}", seen.len()), Source::Valorant, "Lower your sensitivity", 0,
                format!("{} Try a sensitivity that puts you near 320 eDPI for a week, then judge it.", m.saw), None);
            continue;
        }
        let p = match (m.focus.and_then(practice), m.skill) {
            (Some(p), _) => p,
            (None, Some(skill)) => skill_practice(skill),
            (None, None) => continue,
        };
        if seen.contains(&p.task) {
            continue;
        }
        let n = seen.len() + 1;
        first_cue.get_or_insert(p.cue);
        add(format!("f{n}"), Source::AimCoach, p.name, DRILL_MINS, format!("For \u{201c}{}\u{201d}: {}", m.title, p.cue), Some(p.task));
        add(format!("a{n}"), Source::AimLab, p.aimlab, AIMLAB_MINS, "Two runs, same cue. Accuracy first, then speed.".into(), None);
        // Valorant practice for the most important mistake
        if n == 1 {
            add(format!("v{n}"), Source::Valorant, "Valorant practice", 5, p.valorant.into(), None);
        }
        seen.push(p.task);
    }
    if let Some(cue) = first_cue {
        add("dm".into(), Source::Valorant, "Deathmatch", 10, format!("One Deathmatch. Only think about this: {cue}"), None);
    }
    let focus = mistakes.iter().find(|m| m.focus != Some("sens")).map_or("Your videos", |m| m.title.as_str());
    DayPlan { title: format!("Fix: {}", focus.to_lowercase()), focus: focus.into(), blocks }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::diagnose::coach;
    use crate::model::MatchStats;

    fn day() -> NaiveDate {
        NaiveDate::from_ymd_opt(2026, 12, 7).unwrap()
    }

    #[test]
    fn builds_the_routine_from_the_mistakes() {
        let state = State { val: MatchStats { hs: Some(15.2), dpi: Some(400.0), sens: Some(1.5), ..MatchStats::default() }, ..State::default() };
        let plan = routine(&state, &coach(&state, &crate::diagnose::Evidence::default()), day());
        let names: Vec<_> = plan.blocks.iter().map(|b| b.name.as_str()).collect();
        assert_eq!(names, vec!["Grid Flick", "Clear the Angles", "Sixshot", "Valorant practice", "Lower your sensitivity", "Deathmatch"]);
        assert_eq!(plan.blocks[2].src, Source::AimLab);
        assert_eq!(plan.blocks[1].task.as_deref(), Some("clear"));
        assert_eq!(plan.title, "Fix: match headshot rate is low");
        assert!(plan.blocks[4].note.contains("eDPI is 600"));
    }

    #[test]
    fn nothing_to_go_on_gives_the_usual_plan() {
        let state = State::default();
        assert_eq!(routine(&state, &[], day()), plan_for(&state, day()));
    }
}
