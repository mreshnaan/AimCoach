//! Written advice from the report, for when no Claude API key is set.
use chrono::NaiveDate;
use coach::data::{drill_name, library};
use coach::diagnose::{diagnose, weakest};
use coach::plan::plan_for;
use coach::State;

pub fn written_advice(state: &State, today: NaiveDate) -> String {
    if state.latest_test().is_none() {
        return "I haven't seen you aim yet. Take the full assessment on the Train screen (about 90 seconds); \
then I can tell you your biggest mistake and build your plan around it.\n\n\
Add a Claude API key in Settings to talk it through with the live coach."
            .into();
    }
    let skill = weakest(state)[0];
    let lib = library(skill);
    let top = diagnose(state).into_iter().next();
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
    fn without_a_test_it_points_to_the_assessment() {
        assert!(written_advice(&State::default(), day()).contains("full assessment"));
    }

    #[test]
    fn with_a_test_it_names_the_issue_the_drills_and_the_plan() {
        let text = written_advice(&coach::sample::sample_state(day()), day());
        assert!(text.contains("Your biggest issue"));
        assert!(text.contains("Aim Lab:"));
        assert!(text.contains("Today's plan"));
        assert!(text.contains("Cue:"));
    }
}
