//! The coach must give the same answers as the browser app on the sample player
//! (fixture made by tools/coach_reference.mjs).
use chrono::NaiveDate;
use coach::{sample::sample_state, score, Skill};
use serde_json::Value;

fn reference() -> Value {
    serde_json::from_str(include_str!("fixtures/js_reference.json")).unwrap()
}

fn today() -> NaiveDate {
    NaiveDate::from_ymd_opt(2026, 12, 7).unwrap()
}

#[test]
fn sample_scores_match_js() {
    let js = reference();
    let state = sample_state(today());
    let skills = &state.latest_test().unwrap().skills;
    for k in Skill::ALL {
        assert_eq!(skills[&k] as u64, js["skills"][k.key()].as_u64().unwrap(), "{k:?}");
    }
    let overall = score::overall(skills);
    assert_eq!(overall as u64, js["overall"].as_u64().unwrap());
    assert_eq!(score::rank_name(overall), js["rank"].as_str().unwrap());
}

#[test]
fn sample_diagnosis_matches_js() {
    let js = reference();
    let state = sample_state(today());
    let weakest: Vec<&str> = coach::diagnose::weakest(&state).iter().map(|k| k.key()).collect();
    assert_eq!(serde_json::json!(weakest), js["weakest"]);
    let mut ours = serde_json::to_value(coach::diagnose::diagnose(&state)).unwrap();
    for m in ours.as_array_mut().unwrap() {
        m["sev"] = serde_json::json!((m["sev"].as_f64().unwrap() * 1000.0).round() / 1000.0);
    }
    assert_eq!(ours, js["mistakes"]);
}

#[test]
fn sample_week_plan_matches_js() {
    let js = reference();
    let state = sample_state(today());
    for (i, expected) in js["plan"].as_array().unwrap().iter().enumerate() {
        let plan = coach::plan::plan_for(&state, coach::dates::add_days(today(), i as i64));
        assert_eq!(&serde_json::to_value(plan).unwrap(), expected, "day {i}");
    }
}

#[test]
fn sample_streak() {
    let state = sample_state(today());
    // the sample trains on days 1..19 back except 2, 5, 8, ...; today is still open
    assert_eq!(coach::plan::current_streak(&state, today()), 1);
    assert_eq!(coach::plan::current_streak(&state, coach::dates::add_days(today(), -3)), 2);
    assert_eq!(coach::plan::training_days(&state, today(), 28), 13);
}
