use std::path::{Path, PathBuf};

use analyzer::hud;
use analyzer::image::Bgr;
use analyzer::readers::Team;
use serde_json::Value;

pub fn fixtures() -> (PathBuf, Value) {
    let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures");
    let v = serde_json::from_str(&std::fs::read_to_string(dir.join("expected.json")).unwrap()).unwrap();
    (dir, v)
}

fn load(dir: &Path, case: &Value, region: &str) -> Bgr {
    Bgr::load_png(&dir.join("crops").join(case["crops"][region].as_str().unwrap())).unwrap()
}

#[test]
fn hud_readings_match_python() {
    let (dir, v) = fixtures();
    let (mut total, mut bad) = (0, vec![]);
    for case in v["cases"].as_array().unwrap() {
        let id = case["id"].as_str().unwrap();
        let kf = load(&dir, case, "killfeed");
        let tall = load(&dir, case, "killfeed_tall");
        let bars: Vec<(usize, usize)> = case["feed_bars"].as_array().unwrap().iter()
            .map(|b| (b[0].as_u64().unwrap() as usize, b[1].as_u64().unwrap() as usize)).collect();
        total += 1;
        if hud::feed_bars(&kf) != bars { bad.push(format!("{id} feed_bars")); }
        if hud::has_red_bar(&load(&dir, case, "report")) != case["red_bar"].as_bool().unwrap() {
            bad.push(format!("{id} red_bar"));
        }
        let mask: String = hud::text_mask(&kf).iter().map(|b| if *b { '1' } else { '0' }).collect();
        let diff = mask.chars().zip(case["text_mask"].as_str().unwrap().chars()).filter(|(a, b)| a != b).count();
        if diff > 15 { bad.push(format!("{id} text_mask differs in {diff} of 3072")); } // < 0.5%: below the 2% change threshold
        for t in case["team_at"].as_array().unwrap() {
            let want = match t[2].as_str() { Some("ally") => Some(Team::Ally), Some("enemy") => Some(Team::Enemy), _ => None };
            total += 1;
            if hud::team_at(&kf, t[0].as_f64().unwrap(), t[1].as_f64().unwrap()) != want { bad.push(format!("{id} team_at {t}")); }
        }
        for h in case["headshot"].as_array().unwrap() {
            total += 1;
            if hud::headshot(&tall, h[0].as_f64().unwrap(), h[1].as_f64().unwrap()) != h[2].as_bool().unwrap() {
                bad.push(format!("{id} headshot {h}"));
            }
        }
    }
    println!("{} of {total} readings differ: {bad:#?}", bad.len());
    assert!(bad.len() * 100 <= total, "more than 1% of HUD readings differ from Python");
}
