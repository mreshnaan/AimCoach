//! Compare a Rust result with the Python reference for the same clip.
use crate::clip::ClipResult;
use crate::readers::same_name;

const T_TOL: f64 = 0.35; // a little over 3 sampled frames

/// (time, other player's name) per kill or death.
type Events = Vec<(f64, String)>;

/// Differences that matter for coaching: kills, deaths (who and when) and the death screen's agent.
pub fn compare(reference: &ClipResult, candidate: &ClipResult) -> Vec<String> {
    let mut diffs = vec![];
    let events = |r: &ClipResult| -> (Events, Events) {
        (r.kills.iter().map(|k| (k.t, k.victim.clone())).collect(),
         r.deaths.iter().map(|d| (d.t, d.killer.clone().unwrap_or_default())).collect())
    };
    let (rk, rd) = events(reference);
    let (ck, cd) = events(candidate);
    for (what, a, b) in [("kill", &rk, &ck), ("death", &rd, &cd)] {
        for (t, who) in a {
            if !b.iter().any(|(t2, w2)| (t - t2).abs() <= T_TOL && (who.is_empty() || same_name(who, w2))) {
                diffs.push(format!("{what} at {t}s ({who}) missing"));
            }
        }
        for (t, who) in b {
            if !a.iter().any(|(t2, w2)| (t - t2).abs() <= T_TOL && (who.is_empty() || same_name(who, w2))) {
                diffs.push(format!("extra {what} at {t}s ({who})"));
            }
        }
    }
    let agent = |r: &ClipResult| r.death_report.as_ref().and_then(|d| d.killer_agent.clone());
    if agent(reference) != agent(candidate) {
        diffs.push(format!("death screen agent {:?} vs {:?}", agent(reference), agent(candidate)));
    }
    diffs
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::clip::Kill;

    #[test]
    fn same_kill_a_frame_apart_matches() {
        let a = ClipResult { kills: vec![Kill { t: 4.0, victim: "Eurus".into(), headshot: false }], ..Default::default() };
        let b = ClipResult { kills: vec![Kill { t: 4.1, victim: "Urus".into(), headshot: true }], ..Default::default() };
        assert!(compare(&a, &b).is_empty());
        assert_eq!(compare(&a, &ClipResult::default()).len(), 1);
    }
}
