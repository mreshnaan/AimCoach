//! Earlier versions started a new database with a made-up sample player; the app now shows only real data.
use coach::model::MatchStats;
use coach::State;
use store::Store;

use crate::state::today;

/// Deletes the made-up sample player that earlier versions put in a new database. Match stats fields the
/// player changed while the sample was shown are kept; fields still holding the sample's values are not.
pub fn clear_sample(store: &mut Store) -> anyhow::Result<()> {
    let state = store.load_state()?;
    if state.sample {
        let val = own_fields(state.val, &coach::sample::sample_state(today()).val);
        store.replace_state(&State { val, ..State::default() })?;
    }
    Ok(())
}

fn own_fields(v: MatchStats, sample: &MatchStats) -> MatchStats {
    let num = |a: Option<f64>, b: Option<f64>| a.filter(|_| a != b);
    MatchStats {
        rank: v.rank.filter(|r| Some(r) != sample.rank.as_ref()),
        hs: num(v.hs, sample.hs),
        adr: num(v.adr, sample.adr),
        kd: num(v.kd, sample.kd),
        dpi: num(v.dpi, sample.dpi),
        sens: num(v.sens, sample.sens),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_only_fields_the_player_changed() {
        let sample = coach::sample::sample_state(today()).val;
        let typed = MatchStats { rank: Some("Bronze".into()), hs: Some(11.18), kd: Some(0.73), ..sample.clone() };
        let kept = own_fields(typed, &sample);
        assert_eq!((kept.rank.as_deref(), kept.hs, kept.kd), (Some("Bronze"), Some(11.18), Some(0.73)));
        assert_eq!((kept.adr, kept.dpi, kept.sens), (None, None, None));
    }
}
