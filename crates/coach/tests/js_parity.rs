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
