//! Kill feed: rows of OCR words -> (killer, victim) entries, merged into the clip's feed without repeats.
use super::names::{is_name, same_name};
use super::{FeedEntry, OcrItem};

/// One player cannot die twice this quickly: a second entry is a re-read of the first.
pub const REPEAT_S: f64 = 6.0;

/// Kill feed rows -> (killer word, victim word). A row reads 'killer [gun icon] victim'; self-kills are dropped.
pub fn killfeed(rows: &[Vec<OcrItem>]) -> Vec<(OcrItem, OcrItem)> {
    rows.iter()
        .filter_map(|row| {
            let words: Vec<&OcrItem> = row.iter().filter(|w| is_name(&w.text)).collect();
            let (first, last) = (words.first()?, words.last()?);
            (words.len() >= 2 && !same_name(&first.text, &last.text)).then(|| ((*first).clone(), (*last).clone()))
        })
        .collect()
}

/// Is `e` the same kill as `f`, seen at time `t`? The same killer and victim, or the same victim killed by
/// the same team within REPEAT_S (a misread killer name, e.g. read mid-animation). A revive has an ally
/// killer, so a later death of the revived player is a different kill.
fn is_repeat(e: &FeedEntry, f: &FeedEntry, t: f64) -> bool {
    same_name(&e.victim, &f.victim)
        && (same_name(&e.killer, &f.killer) || (e.killer_team == f.killer_team && t - f.t <= REPEAT_S))
}

/// Add new entries to `feed`, stamped with `t`; returns how many were added. For a repeat the more
/// confident read of the killer is kept.
pub fn merge_feed(feed: &mut Vec<FeedEntry>, entries: Vec<FeedEntry>, t: f64) -> usize {
    let mut added = 0;
    for mut e in entries {
        match feed.iter().position(|f| is_repeat(&e, f, t)) {
            None => {
                e.t = t;
                feed.push(e);
                added += 1;
            }
            Some(i) => {
                let f = &mut feed[i];
                if e.conf > f.conf && !same_name(&e.killer, &f.killer) {
                    f.killer = e.killer;
                    f.conf = e.conf;
                }
            }
        }
    }
    added
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::readers::Team;

    fn word(t: &str, x: f64) -> OcrItem {
        OcrItem { text: t.into(), x, y: 10.0, conf: 1.0 }
    }

    fn entry(killer: &str, victim: &str, team: Option<Team>, conf: f64) -> FeedEntry {
        FeedEntry { killer: killer.into(), victim: victim.into(), killer_team: team, conf, ..Default::default() }
    }

    fn pairs(rows: &[Vec<OcrItem>]) -> Vec<(String, String)> {
        killfeed(rows).into_iter().map(|(k, v)| (k.text, v.text)).collect()
    }

    #[test]
    fn rows_noise_and_self_kills() {
        let row = |ws: &[&str]| ws.iter().enumerate().map(|(i, w)| word(w, i as f64 * 50.0)).collect::<Vec<_>>();
        let rows = vec![row(&["HayaXXVI", "-1-", "Hush"]), row(&["ClientFPS", "Shooting Error"]), row(&["SanZzz", "1"]),
                        row(&["WasabiNick", "WasabiNick"])];
        assert_eq!(pairs(&rows), vec![("HayaXXVI".into(), "Hush".into())]);
    }

    #[test]
    fn names_in_any_script() {
        let rows = vec![vec![word("IceRayy", 50.0), word("山川菊美", 300.0)]];
        assert_eq!(pairs(&rows), vec![("IceRayy".into(), "山川菊美".into())]);
    }

    #[test]
    fn skips_repeats() {
        let mut feed = vec![];
        assert_eq!(merge_feed(&mut feed, vec![entry("Eurus", "QwQkern126", None, 0.0)], 1.0), 1);
        assert_eq!(merge_feed(&mut feed, vec![entry("Urus", "QwQkern126", None, 0.0)], 1.5), 0);
        assert_eq!(feed[0].t, 1.0);
    }

    #[test]
    fn keeps_clearer_read_of_same_kill() {
        let mut feed = vec![];
        merge_feed(&mut feed, vec![entry("FO1", "SanZzz", Some(Team::Enemy), 0.6)], 24.7);
        assert_eq!(merge_feed(&mut feed, vec![entry("WasabiNick", "SanZzz", Some(Team::Enemy), 0.98)], 25.3), 0);
        assert_eq!((feed.len(), feed[0].killer.as_str()), (1, "WasabiNick"));
    }

    #[test]
    fn revive_then_death_are_two_entries() {
        let mut feed = vec![];
        merge_feed(&mut feed, vec![entry("Eurus", "pOtatoCorner", Some(Team::Ally), 0.0)], 3.7);
        assert_eq!(merge_feed(&mut feed, vec![entry("QwQkern126", "pOtatoCorner", Some(Team::Enemy), 0.0)], 5.6), 1);
        assert_eq!(feed.len(), 2);
    }
}
