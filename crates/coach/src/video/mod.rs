//! One video's report: its fights (shots, kills and deaths close together in time), how each went, and the
//! biggest mistakes across the video with drills for them. Works on the analyser's timeline; no video access.
mod mistakes;

use serde::Serialize;

pub use mistakes::Mistake;

/// A new fight starts after this long without a shot, kill or death, seconds.
pub const FIGHT_GAP: f64 = 3.0;
/// Movement error above this (degrees) means you were moving when you shot.
pub const MOVING_DEG: f64 = 0.5;
/// Firing error above this (degrees) means a long spray (the first bullets are accurate).
pub const SPRAY_DEG: f64 = 1.5;

/// A reading of the ammo counter: `count` bullets fired since the last one, with the game's shooting error then.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct ShotSample {
    pub t: f64,
    pub count: i64,
    pub firing_err: Option<f64>,
    pub movement_err: Option<f64>,
}

/// What the analyser saw in one video.
#[derive(Clone, Debug, Default)]
pub struct Timeline {
    pub duration: f64,
    /// Kill times, and whether each was a headshot.
    pub kills: Vec<(f64, bool)>,
    pub deaths: Vec<f64>,
    pub shots: Vec<ShotSample>,
}

#[derive(Serialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum Outcome {
    /// Got a kill and lived.
    Won,
    /// Got a kill and died.
    Traded,
    /// Died without a kill.
    Lost,
    /// Shot without a kill or a death.
    Open,
}

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Fight {
    pub start: f64,
    pub end: f64,
    pub shots: i64,
    pub kills: u32,
    pub headshots: u32,
    pub died: bool,
    pub outcome: Outcome,
    /// Share of the shots fired while moving, when the error was readable.
    pub moving: Option<f64>,
    /// Whether the spray ran long (firing error climbed past the accurate first bullets).
    pub long_spray: bool,
    /// Seconds from the first shot to the first kill.
    pub time_to_kill: Option<f64>,
    /// What stood out, in a few words each.
    pub notes: Vec<String>,
}

/// Shares of shot readings: (fired while moving, fired deep in a spray), each with how many readings it used.
#[derive(Serialize, Clone, Copy, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Habits {
    pub moving: Option<f64>,
    pub moving_readings: usize,
    pub spraying: Option<f64>,
    pub spray_readings: usize,
}

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct VideoReport {
    pub duration: f64,
    pub kills: u32,
    pub headshots: u32,
    pub deaths: u32,
    pub shots: i64,
    pub habits: Habits,
    pub fights: Vec<Fight>,
    /// The biggest mistakes first (at most three).
    pub mistakes: Vec<Mistake>,
}

#[derive(Clone, Copy)]
enum Event {
    Shot(usize),
    Kill(bool),
    Death,
}

/// Splits the timeline into fights and finds the mistakes.
pub fn report(v: &Timeline) -> VideoReport {
    let fights = fights(v);
    let habits = habits(&v.shots);
    let kills = v.kills.len() as u32;
    let headshots = v.kills.iter().filter(|k| k.1).count() as u32;
    let shots = v.shots.iter().map(|s| s.count.max(0)).sum();
    let mut r = VideoReport { duration: v.duration, kills, headshots, deaths: v.deaths.len() as u32, shots, habits, fights, mistakes: vec![] };
    r.mistakes = mistakes::find(&r);
    r
}

/// Many videos as one report: every fight, totals, and habits over all their shots.
pub fn combined(videos: &[Timeline]) -> VideoReport {
    let shots: Vec<ShotSample> = videos.iter().flat_map(|v| v.shots.iter().cloned()).collect();
    let mut r = VideoReport {
        duration: videos.iter().map(|v| v.duration).sum(),
        kills: videos.iter().map(|v| v.kills.len() as u32).sum(),
        headshots: videos.iter().map(|v| v.kills.iter().filter(|k| k.1).count() as u32).sum(),
        deaths: videos.iter().map(|v| v.deaths.len() as u32).sum(),
        shots: shots.iter().map(|s| s.count.max(0)).sum(),
        habits: habits(&shots),
        fights: videos.iter().flat_map(fights).collect(),
        mistakes: vec![],
    };
    r.mistakes = mistakes::find(&r);
    r
}

fn fights(v: &Timeline) -> Vec<Fight> {
    let mut events: Vec<(f64, Event)> = v.shots.iter().enumerate().filter(|(_, s)| s.count > 0).map(|(i, s)| (s.t, Event::Shot(i))).collect();
    events.extend(v.kills.iter().map(|&(t, hs)| (t, Event::Kill(hs))));
    events.extend(v.deaths.iter().map(|&t| (t, Event::Death)));
    events.sort_by(|a, b| a.0.total_cmp(&b.0));
    let mut out = Vec::new();
    let mut group: Vec<(f64, Event)> = Vec::new();
    for e in events {
        if group.last().is_some_and(|last| e.0 - last.0 > FIGHT_GAP) {
            out.push(fight(&group, &v.shots));
            group.clear();
        }
        group.push(e);
    }
    if !group.is_empty() {
        out.push(fight(&group, &v.shots));
    }
    out
}

fn fight(events: &[(f64, Event)], all: &[ShotSample]) -> Fight {
    let samples: Vec<&ShotSample> = events.iter().filter_map(|e| if let Event::Shot(i) = e.1 { Some(&all[i]) } else { None }).collect();
    let kill_times: Vec<(f64, bool)> = events.iter().filter_map(|e| if let Event::Kill(hs) = e.1 { Some((e.0, hs)) } else { None }).collect();
    let died = events.iter().any(|e| matches!(e.1, Event::Death));
    let shots = samples.iter().map(|s| s.count).sum();
    let kills = kill_times.len() as u32;
    let headshots = kill_times.iter().filter(|k| k.1).count() as u32;
    let h = habits(&samples.iter().map(|s| (*s).clone()).collect::<Vec<_>>());
    let long_spray = samples.iter().any(|s| s.firing_err.is_some_and(|e| e > SPRAY_DEG));
    let time_to_kill = match (samples.first(), kill_times.first()) {
        (Some(s), Some(k)) if k.0 >= s.t => Some(k.0 - s.t),
        _ => None,
    };
    let outcome = match (kills > 0, died) {
        (true, false) => Outcome::Won,
        (true, true) => Outcome::Traded,
        (false, true) => Outcome::Lost,
        (false, false) => Outcome::Open,
    };
    let mut notes = Vec::new();
    if headshots > 0 {
        notes.push(if headshots == 1 { "headshot kill".into() } else { format!("{headshots} headshot kills") });
    }
    if died && shots == 0 {
        notes.push("died without firing".into());
    }
    if h.moving.is_some_and(|m| m >= 0.5) {
        notes.push("moved while shooting".into());
    }
    if long_spray {
        notes.push("long spray".into());
    }
    if kills == 0 && shots >= 8 {
        notes.push(format!("{shots} shots, no kill"));
    }
    Fight {
        start: events[0].0, end: events[events.len() - 1].0, shots, kills, headshots, died, outcome,
        moving: h.moving, long_spray, time_to_kill, notes,
    }
}

/// Shares of readings fired while moving and deep in a spray, weighted by bullets.
fn habits(shots: &[ShotSample]) -> Habits {
    let share = |pick: fn(&ShotSample) -> Option<f64>, over: f64| {
        let read: Vec<(f64, i64)> = shots.iter().filter(|s| s.count > 0).filter_map(|s| pick(s).map(|e| (e, s.count))).collect();
        let total: i64 = read.iter().map(|r| r.1).sum();
        let hit: i64 = read.iter().filter(|r| r.0 > over).map(|r| r.1).sum();
        ((total > 0).then(|| hit as f64 / total as f64), read.len())
    };
    let (moving, moving_readings) = share(|s| s.movement_err, MOVING_DEG);
    let (spraying, spray_readings) = share(|s| s.firing_err, SPRAY_DEG);
    Habits { moving, moving_readings, spraying, spray_readings }
}

#[cfg(test)]
mod tests;
