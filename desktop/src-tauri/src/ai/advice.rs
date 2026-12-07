//! Written advice from everything the coach has (aim test, match stats, Riot matches, videos, Aim Lab and range
//! scores), for when no Claude API key is set.
use chrono::NaiveDate;
use coach::diagnose::{coach, Evidence};
use coach::plan::{DayPlan, Source};
use coach::routine::routine;
use coach::State;

const NO_KEY: &str = "add a Claude API key in Settings to talk it through with the live coach";

pub fn written_advice(state: &State, e: &Evidence, today: NaiveDate) -> String {
    let mistakes = coach(state, e);
    let sources = sources(state, e);
    if sources.is_empty() {
        return format!("I don't have anything of yours to look at yet. Analyse your clips on the Clips screen, sync your \
matches from the Riot Client on the Matches screen, or take the full assessment on the Train screen.\n\nThen {NO_KEY}.");
    }
    let points: String = if mistakes.is_empty() {
        "Nothing stands out as a clear weakness. Keep the routine and push your scores up.\n\n".into()
    } else {
        mistakes.iter().take(3).enumerate()
            .map(|(i, m)| format!("{}. {}\n{}\n{}\n\n", i + 1, m.title, m.saw, m.why))
            .collect()
    };
    let plan = routine(state, &mistakes, today);
    let practice = practice_lines(&plan);
    let practice = if practice.is_empty() { String::new() } else { format!("How your practice is going:\n{practice}\n") };
    format!(
        "Here is your written advice ({NO_KEY}).\n\nWhat I looked at: {sources}.\n\nFix these first:\n\n{points}\
Your routine today, {title} (on the Plan screen too, with a button to start each drill):\n{blocks}\n{practice}\
Play it, then analyse your next clips and sync your matches: I'll compare them with these numbers.",
        sources = sources.join(", "),
        title = plan.title.to_lowercase(),
        blocks = routine_lines(&plan),
    )
}

/// What the advice is based on, in words.
fn sources(state: &State, e: &Evidence) -> Vec<String> {
    let mut out = Vec::new();
    if let Some(t) = state.latest_test() {
        out.push(format!("your aim test on {}", t.d));
    }
    if let Some(h) = e.hits {
        out.push(format!("your last {} Riot matches", h.matches));
    } else if state.val.hs.is_some() || state.val.edpi().is_some() {
        out.push("your match stats".into());
    }
    if let Some(v) = e.videos {
        out.push(format!("{} fights in your videos", v.fights.len()));
    }
    if !state.logs.is_empty() {
        out.push(format!("{} logged Aim Lab and range runs", state.logs.len()));
    }
    out
}

/// The routine as lines: where each block is played, how long, and its note.
fn routine_lines(plan: &DayPlan) -> String {
    plan.blocks.iter().map(|b| {
        let place = match b.src {
            Source::AimCoach => "Aim Coach range",
            Source::AimLab => "Aim Lab",
            Source::Valorant => "Valorant",
        };
        let mins = if b.mins > 0 { format!(", {} min", b.mins) } else { String::new() };
        format!("- {place}: {}{mins}. {}\n", b.name, b.note)
    }).collect()
}

/// Range and Aim Lab blocks already played, with how they're going.
fn practice_lines(plan: &DayPlan) -> String {
    plan.blocks.iter()
        .filter(|b| b.src != Source::Valorant && b.target.contains(" run"))
        .map(|b| format!("- {}: {}\n", b.name, b.target))
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use coach::model::AimlabLog;

    fn day() -> NaiveDate {
        NaiveDate::from_ymd_opt(2026, 12, 7).unwrap()
    }

    #[test]
    fn with_no_data_it_says_where_to_get_some() {
        let text = written_advice(&State::default(), &Evidence::default(), day());
        assert!(text.contains("Analyse your clips") && text.contains("full assessment"));
    }

    #[test]
    fn without_a_test_it_coaches_from_match_stats_and_practice() {
        let mut state = State::default();
        state.val.hs = Some(15.2);
        state.logs = vec![
            AimlabLog { d: "2026-12-05".into(), task: "Sixshot".into(), score: 800 },
            AimlabLog { d: "2026-12-06".into(), task: "Sixshot".into(), score: 900 },
        ];
        let text = written_advice(&state, &Evidence::default(), day());
        assert!(text.contains("What I looked at: your match stats, 2 logged Aim Lab and range runs."));
        assert!(text.contains("1. Match headshot rate is low"));
        assert!(text.contains("- Aim Coach range: Clear the Angles, 6 min."));
        assert!(text.contains("- Aim Lab: Sixshot, 4 min."));
        assert!(text.contains("- Sixshot: 2 runs: last 900, best 900, up 13% on your first"));
    }

    #[test]
    fn with_a_test_it_names_the_issues_and_the_routine() {
        let text = written_advice(&coach::sample::sample_state(day()), &Evidence::default(), day());
        assert!(text.contains("your aim test on"));
        assert!(text.contains("1. "));
        assert!(text.contains("Your routine today"));
    }
}
