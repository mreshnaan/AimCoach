//! The sample player shown before the user has data of their own (sample.js).
use chrono::NaiveDate;

use crate::dates::{add_days, day_key};
use crate::model::*;
use crate::score::skills_from_raw;

fn skills(v: [u32; 5]) -> Skills {
    Skill::ALL.into_iter().zip(v).collect()
}

pub fn sample_state(today: NaiveDate) -> State {
    let day = |n: i64| day_key(add_days(today, -n));
    let raw = RawDrills {
        flick: Some(ClickStats { acc: 0.74, t: 610.0, sd: 240.0, over: 6, under: 2, hits: 31, shots: 42 }),
        precision: Some(ClickStats { acc: 0.55, t: 980.0, sd: 300.0, over: 5, under: 4, hits: 17, shots: 31 }),
        tracking: Some(TrackStats { on: 0.52 }),
        peek: Some(PeekStats { rt: 395.0, head: 0.38, off_n: 42.0, off_abs: 48.0, hits: 7, peeks: 8 }),
    };
    let blocks = ["w1", "w2", "a1", "a2", "b1"];
    let done = (1..20).filter(|i| i % 3 != 2)
        .map(|i| (day(i), blocks[..2 + (i as usize % 4)].iter().map(|s| s.to_string()).collect()))
        .collect();
    let log = |n, task: &str, score| AimlabLog { d: day(n), task: task.into(), score };
    let drill = |n, drill: &str, score| DrillRun { d: day(n), drill: drill.into(), score };
    State {
        sample: true,
        tests: vec![
            AimTest { d: day(20), skills: skills([560, 330, 450, 520, 390]), raw: None },
            AimTest { d: day(12), skills: skills([610, 380, 490, 560, 450]), raw: None },
            AimTest { d: day(3), skills: skills_from_raw(&raw), raw: Some(raw) },
        ],
        drills: vec![drill(2, "precision", 401), drill(1, "peek", 540)],
        logs: vec![
            log(18, "Gridshot", 68500), log(11, "Gridshot", 72300), log(2, "Gridshot", 74800),
            log(15, "Microshot", 41200), log(4, "Microshot", 44900),
            log(9, "Strafetrack", 6100), log(1, "Strafetrack", 6650),
        ],
        val: MatchStats {
            rank: Some("Gold".into()), hs: Some(16.0), adr: Some(128.0), kd: Some(0.96), dpi: Some(800.0),
            sens: Some(0.52),
        },
        done,
    }
}
