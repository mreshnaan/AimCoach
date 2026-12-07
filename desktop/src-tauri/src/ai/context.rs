//! What the AI coach knows: its instructions and the player's own numbers. No names or account details.
use chrono::NaiveDate;
use coach::data::{AIMLAB_TASKS, RANKS};
use coach::diagnose::{coach, weakest};
use coach::video::{Outcome, VideoReport};
use coach::plan::{current_streak, plan_for, training_days};
use coach::{score, State};
use serde_json::{json, Value};
use store::ClipTotals;

/// Earlier test scores sent for the trend.
const TREND_TESTS: usize = 8;

pub const SYSTEM: &str = "You are a personal Valorant aim coach inside the Aim Coach desktop app, talking one-to-one \
with your student like a real coach in a session.
Be direct, warm and specific. Always use the student's own numbers from the data below. Explain the mistake, why it \
loses fights in Valorant, and exactly what to do about it.
You also guide their routine: the app builds a daily plan (shown in the data as todaysPlan) from their weakest skills. \
Explain why each block is there, adjust it when they ask (less time, a warm-up only, a different focus) and keep them \
consistent; the streak and training days show how regular they are.
Recommend from three sources: Aim Coach drills (Flick, Precision, Tracking, Peek), Aim Lab tasks and Valorant practice \
(Range, Deathmatch, custom games). Give one clear cue to think about.
The aim rank (Iron to Radiant) measures aim only: never promise a Valorant rank. Clip numbers come from the player's \
own recorded clips, so treat them as a sample, not their whole match history.
videoHabits come from the player's analysed videos: how often they shot while moving or deep in a spray, and how \
many fights they won, traded or lost. If there is no test yet, coach from the mistakes, match stats and videos you \
have; suggest the full assessment on the Train screen only as a way to add an aim score and plan.
Keep answers under 200 words unless asked for more. Plain text only: short paragraphs and lines starting with \"- \". \
No markdown headings, tables or bold.";

/// The player's data as JSON for the coach.
/// `videos`: all analysed clips as one report, when there are any.
pub fn student_data(state: &State, clips: &ClipTotals, videos: Option<&VideoReport>, today: NaiveDate) -> Value {
    let latest = state.latest_test().map(|t| {
        let overall = score::overall(&t.skills);
        json!({ "date": t.d, "skills": t.skills, "aimScore": overall,
            "aimRank": RANKS[score::rank_index(overall)].1, "raw": t.raw })
    });
    let start = state.tests.len().saturating_sub(TREND_TESTS);
    let trend: Vec<Value> = state.tests[start..].iter()
        .map(|t| json!({ "date": t.d, "aimScore": score::overall(&t.skills) }))
        .collect();
    let bests: serde_json::Map<String, Value> = AIMLAB_TASKS.iter()
        .map(|&task| (task, state.best_log(task)))
        .filter(|(_, best)| *best > 0)
        .map(|(task, best)| (task.to_string(), json!(best)))
        .collect();
    let plan = plan_for(state, today);
    json!({
        "today": today.to_string(),
        "latestTest": latest,
        "scoreTrend": trend,
        "videoHabits": videos.map(video_habits),
        "mistakes": coach(state, videos).iter().map(|m| json!({ "title": m.title, "saw": m.saw })).collect::<Vec<_>>(),
        "weakestSkills": state.latest_test().map(|_| weakest(state)),
        "valorantStats": state.val,
        "eDPI": state.val.edpi(),
        "aimLabBests": bests,
        "todaysPlan": { "title": plan.title, "focus": plan.focus,
            "blocks": plan.blocks.iter().map(|b| json!({ "name": b.name, "mins": b.mins, "target": b.target }))
                .collect::<Vec<_>>() },
        "streakDays": current_streak(state, today),
        "trainingDaysLast28": training_days(state, today, 28),
        "clips": clip_stats(clips),
    })
}

/// Habits and fight results over the player's analysed videos.
fn video_habits(r: &VideoReport) -> Value {
    let count = |o: Outcome| r.fights.iter().filter(|f| f.outcome == o).count();
    let round = |x: Option<f64>| x.map(|v| (v * 1000.0).round() / 1000.0);
    json!({ "fights": r.fights.len(), "won": count(Outcome::Won), "traded": count(Outcome::Traded), "lost": count(Outcome::Lost),
        "diedWithoutFiring": r.fights.iter().filter(|f| f.died && f.shots == 0).count(),
        "shareOfBulletsWhileMoving": round(r.habits.moving), "shareOfBulletsDeepInSpray": round(r.habits.spraying),
        "bulletsPerKill": (r.kills > 0).then(|| (r.shots as f64 / r.kills as f64 * 10.0).round() / 10.0) })
}

fn clip_stats(c: &ClipTotals) -> Value {
    if c.clips == 0 {
        return Value::Null;
    }
    let rate = |n: u64, d: u64| (d > 0).then(|| (n as f64 / d as f64 * 1000.0).round() / 1000.0);
    json!({ "clips": c.clips, "kills": c.kills, "deaths": c.deaths, "headshotKills": c.headshots,
        "headshotKillRate": rate(c.headshots, c.kills), "shotsFired": c.shots })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn day() -> NaiveDate {
        NaiveDate::from_ymd_opt(2026, 12, 7).unwrap()
    }

    #[test]
    fn empty_player_has_no_test_and_no_clips() {
        let v = student_data(&State::default(), &ClipTotals::default(), None, day());
        assert!(v["latestTest"].is_null());
        assert!(v["weakestSkills"].is_null());
        assert!(v["clips"].is_null());
        assert_eq!(v["today"], "2026-12-07");
    }

    #[test]
    fn sample_player_sends_scores_plan_and_clip_rates() {
        let state = coach::sample::sample_state(day());
        let clips = ClipTotals { clips: 10, kills: 20, headshots: 5, deaths: 8, shots: 300 };
        let v = student_data(&state, &clips, None, day());
        assert_eq!(v["latestTest"]["aimScore"], 541);
        assert_eq!(v["latestTest"]["aimRank"], "Gold");
        assert!(!v["todaysPlan"]["blocks"].as_array().unwrap().is_empty());
        assert_eq!(v["clips"]["headshotKillRate"], 0.25);
    }
}
