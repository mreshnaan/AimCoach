//! Written advice from the report, for when no Claude API key is set.
use chrono::NaiveDate;
use coach::data::{drill_name, library};
use coach::diagnose::{coach, weakest};
use coach::plan::plan_for;
use coach::video::VideoReport;
use coach::State;

/// `videos`: all analysed clips as one report, when there are any.
pub fn written_advice(state: &State, videos: Option<&VideoReport>, today: NaiveDate) -> String {
    let mistakes = coach(state, videos);
    if state.latest_test().is_none() {
        if mistakes.is_empty() {
            return "I don't have anything of yours to look at yet. Analyse your clips on the Clips screen, sync your \
matches from the Riot Client on the Matches screen, or take the full assessment on the Train screen.\n\n\
Add a Claude API key in Settings to talk it through with the live coach."
                .into();
        }
        let points: String = mistakes.iter().take(3).enumerate()
            .map(|(i, m)| format!("{}. {}\n{}\n{}\n\n", i + 1, m.title, m.saw, m.why))
            .collect();
        return format!(
            "Here is your written advice (add a Claude API key in Settings to talk it through with the live coach).\n\n\
From your videos and match stats, fix these first:\n\n{points}\
Take the full assessment on the Train screen when you can: it adds your aim score and a daily plan built around it."
        );
    }
    let skill = weakest(state)[0];
    let lib = library(skill);
    let top = mistakes.into_iter().next();
    let issue = top.as_ref().map_or_else(|| skill.name().to_string(), |m| m.title.clone());
    let saw = top.map(|m| format!("{}\n", m.saw)).unwrap_or_default();
    let plan = plan_for(state, today);
    let blocks: String = plan.blocks.iter().map(|b| format!("- {} ({} min)\n", b.name, b.mins)).collect();
    format!(
        "Here is your written advice (add a Claude API key in Settings to talk it through with the live coach).\n\n\
Your biggest issue: {issue}.\n{saw}\n\
This week:\n- {drill}, 2 runs a day\n- Aim Lab: {aimlab}\n- {valorant}\n\n\
Today's plan, {title}:\n{blocks}\nCue: {cue}",
        drill = drill_name(lib.drill),
        aimlab = lib.aimlab.join(", "),
        valorant = lib.valorant,
        title = plan.title,
        cue = lib.cue,
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    fn day() -> NaiveDate {
        NaiveDate::from_ymd_opt(2026, 12, 7).unwrap()
    }

    #[test]
    fn with_no_data_it_says_where_to_get_some() {
        let text = written_advice(&State::default(), None, day());
        assert!(text.contains("Analyse your clips") && text.contains("full assessment"));
    }

    #[test]
    fn without_a_test_it_coaches_from_match_stats() {
        let mut state = State::default();
        state.val.hs = Some(15.2);
        let text = written_advice(&state, None, day());
        assert!(text.contains("1. Match headshot rate is low"));
        assert!(text.contains("Your Valorant headshot rate is 15.2%."));
    }

    #[test]
    fn with_a_test_it_names_the_issue_the_drills_and_the_plan() {
        let text = written_advice(&coach::sample::sample_state(day()), None, day());
        assert!(text.contains("Your biggest issue"));
        assert!(text.contains("Aim Lab:"));
        assert!(text.contains("Today's plan"));
        assert!(text.contains("Cue:"));
    }
}
