use super::*;

fn shot(t: f64, count: i64, fire: Option<f64>, moving: Option<f64>) -> ShotSample {
    ShotSample { t, count, firing_err: fire, movement_err: moving }
}

#[test]
fn splits_fights_on_gaps_and_scores_each() {
    let v = Timeline {
        duration: 30.0,
        kills: vec![(2.0, true), (20.5, false)],
        deaths: vec![10.0, 21.0],
        shots: vec![
            shot(1.5, 2, Some(0.2), Some(0.0)),
            shot(1.8, 1, Some(0.4), Some(0.0)),
            shot(19.0, 3, Some(2.5), Some(3.0)),
            shot(20.0, 3, Some(3.0), Some(3.0)),
        ],
    };
    let r = report(&v);
    assert_eq!(r.fights.len(), 3);
    let [a, b, c] = [&r.fights[0], &r.fights[1], &r.fights[2]];
    assert_eq!((a.outcome, a.shots, a.headshots, a.long_spray), (Outcome::Won, 3, 1, false));
    assert!((a.time_to_kill.unwrap() - 0.5).abs() < 1e-9);
    assert_eq!(a.notes, vec!["headshot kill"]);
    assert_eq!((b.outcome, b.shots), (Outcome::Lost, 0));
    assert!(b.notes.contains(&"died without firing".to_string()));
    assert_eq!((c.outcome, c.moving, c.long_spray), (Outcome::Traded, Some(1.0), true));
    assert_eq!((r.kills, r.headshots, r.deaths, r.shots), (2, 1, 2, 9));
}

#[test]
fn habits_weigh_readings_by_bullets() {
    let h = habits(&[shot(0.0, 3, Some(2.0), Some(1.0)), shot(0.1, 1, Some(0.0), None), shot(0.2, 0, Some(9.0), Some(9.0))]);
    assert_eq!(h.moving, Some(1.0));
    assert_eq!(h.spraying, Some(0.75));
    assert_eq!((h.moving_readings, h.spray_readings), (1, 2));
}

#[test]
fn reports_the_biggest_mistakes_with_drills() {
    let mut shots = Vec::new();
    for i in 0..10 {
        shots.push(shot(1.0 + i as f64 * 0.1, 2, Some(if i < 7 { 2.0 } else { 0.2 }), Some(if i < 4 { 2.0 } else { 0.0 })));
    }
    let v = Timeline { duration: 20.0, kills: vec![(2.5, false)], deaths: vec![10.0], shots };
    let r = report(&v);
    let ids: Vec<_> = r.mistakes.iter().map(|m| m.id).collect();
    assert_eq!(ids, vec!["caught", "bullets", "spray"]);
    assert_eq!(r.mistakes[2].drills, vec!["spray", "once"]);
    assert!(r.mistakes[0].detail.contains("1 of your 1 deaths"));
}

#[test]
fn a_clean_video_has_no_mistakes() {
    let v = Timeline { duration: 10.0, kills: vec![(1.2, true)], deaths: vec![], shots: vec![shot(1.0, 1, Some(0.1), Some(0.0))] };
    let r = report(&v);
    assert!(r.mistakes.is_empty());
    assert_eq!(r.fights[0].outcome, Outcome::Won);
}

#[test]
fn an_empty_video_has_no_fights() {
    let r = report(&Timeline::default());
    assert!(r.fights.is_empty() && r.mistakes.is_empty());
}
