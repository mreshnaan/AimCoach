//! The mistakes worth fixing in one video, biggest first, each with what to do and range drills for it.
//! A mistake needs enough evidence (readings, kills or deaths) before it is reported.
use serde::Serialize;

use super::{Outcome, VideoReport, MOVING_DEG, SPRAY_DEG};

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Mistake {
    pub id: &'static str,
    pub title: &'static str,
    /// What the video shows, with numbers.
    pub detail: String,
    /// What to do instead.
    pub fix: &'static str,
    /// Range task ids that train it.
    pub drills: Vec<&'static str>,
    /// How much it matters here, 0..1 (for ordering).
    pub weight: f64,
}

const MAX: usize = 3;
const MIN_READINGS: usize = 3;

fn pct(x: f64) -> String {
    format!("{}%", (x * 100.0).round())
}

pub fn find(r: &VideoReport) -> Vec<Mistake> {
    let mut out = Vec::new();
    let h = &r.habits;

    if let Some(m) = h.moving.filter(|&m| m >= 0.2 && h.moving_readings >= MIN_READINGS) {
        out.push(Mistake {
            id: "moving", title: "Shooting while moving",
            detail: format!("{} of your bullets were fired while moving (movement error over {MOVING_DEG}°). Those go wide.", pct(m)),
            fix: "Stop before you shoot: tap the opposite key to counter-strafe, then click. Move again between bursts.",
            drills: vec!["bots", "repeek"], weight: m,
        });
    }
    if let Some(s) = h.spraying.filter(|&s| s >= 0.3 && h.spray_readings >= MIN_READINGS) {
        out.push(Mistake {
            id: "spray", title: "Spraying too long",
            detail: format!("{} of your bullets were fired deep into a spray (firing error over {SPRAY_DEG}°).", pct(s)),
            fix: "Fire bursts of 2 to 4 bullets and reset, or pull down against the recoil if you must spray.",
            drills: vec!["spray", "once"], weight: s * 0.9,
        });
    }
    let unfired = r.fights.iter().filter(|f| f.died && f.shots == 0).count();
    if unfired > 0 {
        let share = unfired as f64 / r.deaths.max(1) as f64;
        out.push(Mistake {
            id: "caught", title: "Dying without firing",
            detail: format!("{unfired} of your {} deaths came without a shot back.", r.deaths),
            fix: "Clear one angle at a time with your crosshair already where a head would be, and don't walk into angles you haven't checked.",
            drills: vec!["clear", "flash"], weight: 0.4 + 0.6 * share,
        });
    }
    if r.kills >= 3 {
        let hs = r.headshots as f64 / r.kills as f64;
        if hs < 0.25 {
            out.push(Mistake {
                id: "headshots", title: "Few headshots",
                detail: format!("{} of {} kills were headshots ({}).", r.headshots, r.kills, pct(hs)),
                fix: "Keep your crosshair at head height while you move, so the first bullet needs no flick up.",
                drills: vec!["peek", "clear"], weight: 0.25 + (0.25 - hs) * 2.0,
            });
        }
    }
    // only fights you got a kill in: lost fights would count bullets that never could have killed
    let (won_shots, won_kills) = r.fights.iter().filter(|f| f.kills > 0)
        .fold((0i64, 0u32), |(s, k), f| (s + f.shots, k + f.kills));
    if won_kills >= 1 && won_shots > 0 {
        let per_kill = won_shots as f64 / won_kills as f64;
        if per_kill > 8.0 {
            out.push(Mistake {
                id: "bullets", title: "Many bullets per kill",
                detail: format!("In the fights you got a kill, it took {} bullets per kill. A Vandal needs 1 to the head or 4 to the body.", per_kill.round()),
                fix: "Make the first shots count: settle on the head, then click, instead of firing while still correcting.",
                drills: vec!["once", "micro"], weight: (per_kill / 20.0).min(0.8),
            });
        }
    }
    let lost = r.fights.iter().filter(|f| f.outcome == Outcome::Lost && f.shots > 0).count();
    let won = r.fights.iter().filter(|f| f.outcome == Outcome::Won).count();
    if lost >= 2 && lost > won {
        out.push(Mistake {
            id: "duels", title: "Losing the duels you shoot in",
            detail: format!("You shot back but lost {lost} fights and won {won}."),
            fix: "Take fights you can win: peek with your crosshair on the angle, fight one enemy at a time, and fall back after a trade.",
            drills: vec!["trades-live", "repeek"], weight: 0.3 + 0.1 * (lost - won) as f64,
        });
    }

    out.sort_by(|a, b| b.weight.total_cmp(&a.weight));
    out.truncate(MAX);
    out
}
