//! Check analysis results for signs of misreads, so suspicious clips can be looked at by eye.
use std::collections::{BTreeMap, HashMap};

use crate::clip::ClipResult;
use crate::readers::{same_name, Team, MAX_DEGREES};

/// (clip, problem, detail)
pub type Flag = (String, String, String);
pub type Totals = BTreeMap<&'static str, usize>;

const DEATH_SCREEN_WAIT_S: f64 = 3.0; // a death this long before the clip ends should show its death screen
const MAX_OCR_PER_S: f64 = 12.0;

/// Totals over all clips and the problems found, clip by clip.
pub fn audit(results: &BTreeMap<String, ClipResult>, player: &str) -> (Totals, Vec<Flag>) {
    let names = name_counts(results);
    let (mut totals, mut flags) = (Totals::new(), vec![]);
    for (clip, r) in results {
        count(&mut totals, r, player);
        flags.extend(check(r, &names).into_iter().map(|(p, d)| (clip.clone(), p.to_string(), d)));
    }
    (totals, flags)
}

/// How often each name appears in any kill feed. A name seen once is probably a misread.
fn name_counts(results: &BTreeMap<String, ClipResult>) -> HashMap<&str, usize> {
    let mut names = HashMap::new();
    for e in results.values().flat_map(|r| &r.feed) {
        *names.entry(e.killer.as_str()).or_default() += 1;
        *names.entry(e.victim.as_str()).or_default() += 1;
    }
    names
}

fn count(t: &mut Totals, r: &ClipResult, player: &str) {
    let mut add = |k: &'static str, n: usize| *t.entry(k).or_insert(0) += n;
    add("clips", 1);
    add("kills", r.kills.len());
    add("headshot_kills", r.kills.iter().filter(|k| k.headshot).count());
    add("deaths", r.deaths.len());
    add("death_reports", r.death_report.is_some() as usize);
    add("shots", r.shots_fired().max(0) as usize);
    add("shot_reads", r.shots.len());
    add("fire_err_missing", r.shots.iter().filter(|s| s.firing_err.is_none()).count());
    add("revives", r.feed.iter().filter(|e| same_name(&e.killer, player) && e.victim_team == Some(Team::Ally)).count());
}

fn check(r: &ClipResult, names: &HashMap<&str, usize>) -> Vec<(&'static str, String)> {
    let mut out = vec![];
    if r.deaths.len() > 1 {
        out.push(("several deaths in one clip", r.deaths.len().to_string()));
    }
    if let Some(d) = r.deaths.first() {
        if r.death_report.is_none() && r.duration - d.t > DEATH_SCREEN_WAIT_S {
            out.push(("death in the kill feed, no death screen read", d.t.to_string()));
        }
        let feed_killer = d.killer.as_deref().unwrap_or("");
        if let Some(k) = r.death_report.as_ref().and_then(|rep| rep.killer.as_deref()) {
            if !same_name(k, feed_killer) {
                out.push(("killer differs between feed and death screen", format!("{feed_killer} vs {k}")));
            }
        }
    }
    for who in r.feed.iter().flat_map(|e| [&e.killer, &e.victim]) {
        let lonely = names.get(who.as_str()) == Some(&1) && !names.keys().any(|n| n != who && same_name(who, n));
        if lonely {
            out.push(("name seen only once (misread?)", who.clone()));
        }
    }
    for s in r.shots.iter().filter(|s| s.firing_err.is_some_and(|f| f > MAX_DEGREES)) {
        out.push(("firing error over 25 degrees", format!("{:?} at {}s", s.firing_err, s.t)));
    }
    if r.duration > 0.0 && r.ocr_calls as f64 / r.duration > MAX_OCR_PER_S {
        out.push(("over 12 OCR calls per second (slow)", format!("{} in {}s", r.ocr_calls, r.duration)));
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::clip::{Death, Kill};

    #[test]
    fn flags_two_deaths_and_counts_kills() {
        let r = ClipResult { duration: 10.0, kills: vec![Kill { t: 1.0, victim: "x".into(), headshot: true }],
            deaths: vec![Death { t: 2.0, killer: None, headshot: None }, Death { t: 8.0, killer: None, headshot: None }],
            ..Default::default() };
        let (t, flags) = audit(&BTreeMap::from([("c".to_string(), r)]), "Eurus");
        assert_eq!((t["kills"], t["headshot_kills"], t["deaths"]), (1, 1, 2));
        assert!(flags.iter().any(|f| f.1 == "several deaths in one clip"));
        assert!(flags.iter().any(|f| f.1 == "death in the kill feed, no death screen read"));
    }
}
