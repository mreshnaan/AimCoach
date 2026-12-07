//! Mistakes from the player's own videos (all analysed clips as one report), as coaching points.
use super::Found;
use crate::model::Skill;
use crate::video::VideoReport;

/// Which aim skill trains each video mistake (none: it's about movement, not aim).
fn skill(id: &str) -> Option<Skill> {
    match id {
        "headshots" | "caught" => Some(Skill::Placement),
        "bullets" => Some(Skill::Precision),
        "spray" => Some(Skill::Tracking),
        "duels" => Some(Skill::Reaction),
        _ => None,
    }
}

pub(super) fn mistakes(r: &VideoReport, found: &mut Found) {
    let from = format!("In your videos ({} fights): ", r.fights.len());
    for m in &r.mistakes {
        found.push(skill(m.id), 0.5 + 0.5 * m.weight, m.title, format!("{from}{}", m.detail), m.fix);
    }
}

#[cfg(test)]
mod tests {
    use crate::diagnose::coach;
    use crate::model::{MatchStats, State};
    use crate::video::{combined, ShotSample, Timeline};

    fn moving_clip() -> Timeline {
        let shots = (0..6).map(|i| ShotSample { t: 1.0 + i as f64 * 0.1, count: 2, firing_err: Some(0.2), movement_err: Some(3.0) }).collect();
        Timeline { duration: 10.0, kills: vec![(1.8, false)], deaths: vec![], shots }
    }

    #[test]
    fn coaches_from_match_stats_and_videos_without_a_test() {
        let state = State { val: MatchStats { hs: Some(15.2), dpi: Some(400.0), sens: Some(1.5), ..MatchStats::default() }, ..State::default() };
        let titles = |m: Vec<crate::diagnose::Mistake>| m.into_iter().map(|m| m.title).collect::<Vec<_>>();
        assert_eq!(titles(coach(&state, None)), vec!["Match headshot rate is low", "Your sensitivity is high"]);

        let clips = combined(&[moving_clip(), moving_clip()]);
        let all = coach(&state, Some(&clips));
        assert_eq!(all[0].title, "Shooting while moving");
        assert!(all[0].saw.starts_with("In your videos (2 fights): 100% of your bullets"));
        assert_eq!(all.len(), 4); // + many bullets per kill
    }

    #[test]
    fn nothing_to_say_without_any_data() {
        assert!(coach(&State::default(), None).is_empty());
    }
}
