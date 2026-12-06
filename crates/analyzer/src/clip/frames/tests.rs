use std::collections::VecDeque;

use super::*;
use crate::readers::{OcrItem, Opponent};

/// A TextReader that replays canned answers and counts calls.
#[derive(Default)]
struct FakeReader {
    ones: VecDeque<String>,
    calls: usize,
}

impl TextReader for FakeReader {
    fn read(&mut self, _crop: &Bgr, _detail: bool) -> Result<Vec<OcrItem>> {
        self.calls += 1;
        Ok(vec![])
    }

    fn read_one(&mut self, _crop: &Bgr) -> Result<String> {
        self.calls += 1;
        Ok(self.ones.pop_front().unwrap_or_default())
    }
}

fn info(frames: usize) -> VideoInfo {
    VideoInfo { w: 1280, h: 720, fps: 30.0, frames }
}

#[test]
fn report_needs_a_clear_frame_then_settles() {
    let mut r = ReportWatch::new();
    assert_eq!(r.due(true, 0.0), None); // already up when the clip starts: an earlier death
    assert_eq!(r.due(false, 0.1), None);
    assert_eq!(r.due(true, 1.0), None); // just appeared
    assert_eq!(r.due(true, 1.6), Some(1.0)); // settled
    assert_eq!(r.due(true, 2.0), None); // retry no sooner than a second later
    assert_eq!(r.due(true, 2.6), Some(1.0));
}

#[test]
fn magazine_drop_is_shots_with_shooting_error() {
    let mut res = ClipResult::default();
    let mut reader = FakeReader { ones: VecDeque::from(["0.28°".to_string(), "o.10".to_string()]), calls: 0 };
    read_shot(&mut res, &mut reader, &Bgr::new(1280, 720), Some(30), Some(28), 4.0).unwrap();
    assert_eq!(res.shots, vec![Shot { t: 4.0, count: 2, firing_err: Some(0.28), movement_err: Some(0.1) }]);
    read_shot(&mut res, &mut reader, &Bgr::new(1280, 720), Some(28), Some(30), 5.0).unwrap(); // reload
    read_shot(&mut res, &mut reader, &Bgr::new(1280, 720), Some(30), Some(5), 6.0).unwrap(); // swap or misread
    assert_eq!((res.shots.len(), res.ocr_calls), (1, 2));
}

#[test]
fn score_skips_revives_and_falls_back_to_death_screen() {
    let entry = |k: &str, v: &str, team| FeedEntry { t: 1.0, killer: k.into(), victim: v.into(), victim_team: team, ..Default::default() };
    let mut res = ClipResult {
        feed: vec![entry("Eurus", "Sid", Some(Team::Ally)), entry("Urus", "Miks", Some(Team::Enemy))],
        death_report: Some(DeathReport { t: 7.0, killer_agent: None, killer: Some("Miks".into()),
            opponents: vec![Opponent { name: "Miks".into(), dealt: None, taken: None, you_killed: false, killed_you: true }] }),
        ..Default::default()
    };
    score(&mut res, "Eurus");
    assert_eq!(res.kills.iter().map(|k| k.victim.as_str()).collect::<Vec<_>>(), vec!["Miks"]);
    assert_eq!(res.deaths, vec![Death { t: 7.0, killer: Some("Miks".into()), headshot: None }]);
}

#[test]
fn quiet_frames_cost_one_read() {
    let frames = (0..5).map(|n| Ok((n * 3, Bgr::new(1280, 720))));
    let mut reader = FakeReader::default();
    let res = analyse_frames(frames, &info(15), "x.mp4", "Eurus", &mut reader).unwrap();
    assert_eq!((res.duration, res.ocr_calls, reader.calls), (0.5, 1, 1)); // only the first magazine read
    assert!(res.kills.is_empty() && res.deaths.is_empty() && res.death_report.is_none());
}
