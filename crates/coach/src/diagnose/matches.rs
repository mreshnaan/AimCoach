//! Mistakes from the player's Valorant numbers: headshot rate, sensitivity, aim rank vs played rank.
use super::Found;
use crate::data::RANKS;
use crate::model::{MatchStats, Skill};
use crate::score::{js_round, rank_index};
use crate::text::num;

pub(super) fn mistakes(v: &MatchStats, found: &mut Found) {
    if let Some(hs) = v.hs.filter(|hs| *hs != 0.0 && *hs < 18.0) {
        found.add(Skill::Placement, 0.65, "Match headshot rate is low", format!("Your Valorant headshot rate is {}%.", num(hs)),
                  "Players with good crosshair placement usually sit above 20 to 25%.");
        found.focus("headshots");
    }
    let Some(edpi) = v.edpi() else { return };
    if edpi > 450.0 {
        found.add(Skill::Flick, 0.55, "Your sensitivity is high", format!("Your eDPI is {}.", js_round(edpi)),
                  "Most pros play around 200 to 400 eDPI. High sensitivity makes small corrections and overshooting worse.");
        found.focus("sens");
    }
    if edpi < 150.0 {
        found.add(Skill::Tracking, 0.45, "Your sensitivity is very low", format!("Your eDPI is {}.", js_round(edpi)),
                  "Very low sensitivity can make you stop short and lose fast-moving targets.");
    }
}

/// Too many leg hits: the crosshair sits below head height (needs a few hundred hits to say).
pub(super) fn hits(h: &super::Hits, found: &mut Found) {
    let total = h.head + h.body + h.legs;
    if total < 200 {
        return;
    }
    let share = |n: u32| n as f64 / total as f64;
    let (head, legs) = (share(h.head), share(h.legs));
    if legs > 0.12 {
        found.add(Skill::Placement, 0.5 + legs, "Your crosshair sits too low",
                  format!("In your last {} matches, {}% of your hits landed on the legs and {}% on the head.",
                          h.matches, (legs * 100.0).round(), (head * 100.0).round()),
                  "Leg hits do the least damage. Keep the crosshair at head height so the first bullet needs no flick up.");
        found.focus("headshots");
    }
}

/// Aim rank more than one rank away from the rank the player plays in.
pub(super) fn rank_gap(v: &MatchStats, score: u32, found: &mut Found) {
    let Some(rank) = v.rank.as_deref() else { return };
    let Some(played) = RANKS.iter().position(|r| r.1 == rank) else { return };
    let aim = rank_index(score);
    let saw = || format!("Aim at {} level, playing in {rank}.", RANKS[aim].1);
    if aim > played + 1 {
        found.push(None, 0.3, "Your aim is ahead of your rank", saw(),
                   "Game sense, positioning and utility are probably holding you back more than aim. Keep the aim routine short and review your deaths.");
    }
    if aim + 1 < played {
        found.push(None, 0.5, "Your aim is behind your rank", saw(),
                   "Your game sense is carrying you. Aim training will pay off the most right now.");
    }
}
