//! Raw drill measurements -> 0..1000 skill scores, overall score and aim rank (data.js SCORE).
use crate::data::RANKS;
use crate::model::{RawDrills, Skill, Skills};

pub fn clamp01(x: f64) -> f64 {
    x.clamp(0.0, 1.0)
}

/// JavaScript's Math.round: halves round up, also for negatives.
pub fn js_round(x: f64) -> f64 {
    (x + 0.5).floor()
}

pub fn mean(xs: &[f64]) -> f64 {
    if xs.is_empty() { 0.0 } else { xs.iter().sum::<f64>() / xs.len() as f64 }
}

fn to_score(x: f64) -> u32 {
    js_round(x).max(0.0) as u32
}

pub fn skills_from_raw(raw: &RawDrills) -> Skills {
    let mut s = std::collections::BTreeMap::<Skill, f64>::new();
    if let Some(r) = &raw.flick {
        s.insert(Skill::Flick, 1000.0 * (0.55 * clamp01((r.acc - 0.4) / 0.55) + 0.45 * clamp01((1100.0 - r.t) / 700.0)));
    }
    if let Some(r) = &raw.precision {
        s.insert(Skill::Precision,
                 1000.0 * (0.55 * clamp01((r.acc - 0.35) / 0.6) + 0.45 * clamp01((1400.0 - r.t) / 800.0)));
    }
    if let Some(r) = &raw.tracking {
        s.insert(Skill::Tracking, 1000.0 * clamp01((r.on - 0.15) / 0.7));
    }
    if let Some(r) = &raw.peek {
        s.insert(Skill::Reaction, 1000.0 * clamp01((600.0 - r.rt) / 350.0));
        s.insert(Skill::Placement, 1000.0 * (0.5 * clamp01((110.0 - r.off_abs) / 95.0) + 0.5 * r.head));
    }
    s.into_iter().map(|(k, v)| (k, to_score(v))).collect()
}

pub fn skill(skills: &Skills, k: Skill) -> u32 {
    skills.get(&k).copied().unwrap_or(0)
}

/// Mean of the five skills (missing = 0).
pub fn overall(skills: &Skills) -> u32 {
    let xs: Vec<f64> = Skill::ALL.iter().map(|k| skill(skills, *k) as f64).collect();
    to_score(mean(&xs))
}

pub fn rank_index(score: u32) -> usize {
    RANKS.iter().rposition(|r| score >= r.0).unwrap_or(0)
}

pub fn rank_name(score: u32) -> &'static str {
    RANKS[rank_index(score)].1
}

/// The next rank up and its minimum score, or None at the top.
pub fn next_rank(score: u32) -> Option<(u32, &'static str, &'static str)> {
    RANKS.get(rank_index(score) + 1).copied()
}

/// A drill's score: the peek drill covers two skills.
pub fn drill_score(drill: &str, skills: &Skills) -> u32 {
    match drill {
        "peek" => to_score((skill(skills, Skill::Reaction) + skill(skills, Skill::Placement)) as f64 / 2.0),
        "flick" => skill(skills, Skill::Flick),
        "precision" => skill(skills, Skill::Precision),
        "tracking" => skill(skills, Skill::Tracking),
        _ => 0,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rounds_like_javascript() {
        assert_eq!((js_round(2.5), js_round(-2.5), js_round(0.49)), (3.0, -2.0, 0.0));
    }

    #[test]
    fn ranks_by_score() {
        assert_eq!((rank_name(0), rank_name(499), rank_name(500), rank_name(1000)), ("Iron", "Silver", "Gold", "Radiant"));
        assert_eq!(next_rank(541).map(|r| r.0), Some(600));
        assert_eq!(next_rank(990), None);
    }
}
