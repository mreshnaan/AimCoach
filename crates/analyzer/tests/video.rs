use std::path::PathBuf;

use analyzer::config::{find_root, Config};
use analyzer::image::Bgr;
use analyzer::video;
use serde_json::Value;

#[test]
fn ffmpeg_frames_match_opencv_decode() {
    let root = find_root(&PathBuf::from(env!("CARGO_MANIFEST_DIR"))).unwrap();
    let tools = Config::load(&root).unwrap().tools();
    let fix = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures");
    let v: Value = serde_json::from_str(&std::fs::read_to_string(fix.join("expected.json")).unwrap()).unwrap();
    for f in v["frames"].as_array().unwrap() {
        let clip = root.join("data/samples").join(f["clip"].as_str().unwrap());
        if !clip.exists() {
            eprintln!("skipped: {} not found", clip.display());
            continue;
        }
        let info = video::probe(&tools, &clip).unwrap();
        assert_eq!((info.w, info.h), (1280, 720));
        let want = Bgr::load_png(&fix.join("frames").join(f["file"].as_str().unwrap())).unwrap();
        let index = f["index"].as_u64().unwrap() as usize;
        let (i, got) = video::frames(&tools, &clip, &info, 3).unwrap().map(Result::unwrap).find(|(i, _)| *i == index).unwrap();
        assert_eq!(i, index);
        let mad = got.data.iter().zip(&want.data).map(|(a, b)| (*a as i32 - *b as i32).abs() as f64).sum::<f64>() / got.data.len() as f64;
        assert!(mad < 1.5, "mean pixel difference {mad:.2} vs OpenCV");
    }
}

#[test]
fn expands_windows_variables() {
    std::env::set_var("AIMCOACH_TEST_DIR", r"C:\x");
    assert_eq!(analyzer::config::expand_vars(r"%AIMCOACH_TEST_DIR%\Videos"), r"C:\x\Videos");
    assert_eq!(analyzer::config::expand_vars("%NOPE_NOT_SET%"), "%NOPE_NOT_SET%");
}
