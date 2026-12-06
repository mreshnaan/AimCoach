use std::path::PathBuf;

use analyzer::image::Bgr;
use analyzer::ocr::{default_models_dir, Ocr, TextReader};
use analyzer::readers::same_name;
use serde_json::Value;

fn fixtures() -> (PathBuf, Value) {
    let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures");
    let v = serde_json::from_str(&std::fs::read_to_string(dir.join("expected.json")).unwrap()).unwrap();
    (dir, v)
}

/// Every Python word must have a Rust word with the same text (or an OCR-equivalent name) within 3 px.
fn compare(got: &[analyzer::ocr::OcrItem], want: &Value, what: &str, bad: &mut Vec<String>) -> usize {
    let want = want.as_array().unwrap();
    for w in want {
        let (t, x, y) = (w[0].as_str().unwrap(), w[1].as_f64().unwrap(), w[2].as_f64().unwrap());
        let ok = got.iter().any(|g| (g.text == t || same_name(&g.text, t)) && (g.x - x).abs() <= 3.0 && (g.y - y).abs() <= 3.0);
        if !ok { bad.push(format!("{what}: missing {t:?} at ({x:.0},{y:.0}); got {:?}", got.iter().map(|g| &g.text).collect::<Vec<_>>())); }
    }
    want.len()
}

#[test]
fn ocr_matches_python() {
    let (dir, v) = fixtures();
    let mut ocr = Ocr::new(&default_models_dir(), 4).unwrap();
    let (mut total, mut bad) = (0, vec![]);
    for case in v["cases"].as_array().unwrap() {
        let id = case["id"].as_str().unwrap();
        let load = |r: &str| Bgr::load_png(&dir.join("crops").join(case["crops"][r].as_str().unwrap())).unwrap();
        total += compare(&ocr.read(&load("killfeed"), false).unwrap(), &case["read_killfeed"], &format!("{id} killfeed"), &mut bad);
        if !case["read_report"].is_null() {
            total += compare(&ocr.read(&load("report"), true).unwrap(), &case["read_report"], &format!("{id} report"), &mut bad);
        }
        for r in ["mag", "fire_err", "move_err"] {
            total += 1;
            let got = ocr.read_one(&load(r)).unwrap();
            if got != case["read_one"][r].as_str().unwrap() { bad.push(format!("{id} {r}: {got:?} vs {}", case["read_one"][r])); }
        }
    }
    println!("{} of {total} readings differ: {bad:#?}", bad.len());
    assert!(bad.len() * 100 <= total * 3, "more than 3% of OCR readings differ from Python");
}
