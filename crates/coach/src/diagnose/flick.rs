//! Flick drill mistakes: shooting too early, committing too late, over/undershooting, inconsistency.
use super::Found;
use crate::model::{ClickStats, Skill};
use crate::text::{msec, pct};

pub(super) fn mistakes(f: &ClickStats, found: &mut Found) {
    let misses = f.over + f.under;
    if f.acc < 0.7 && f.t < 700.0 {
        found.add(Skill::Flick, 0.8, "You shoot before you\u{2019}re on target",
                  format!("Flick accuracy {} at {} a target. You click while your hand is still moving.", pct(f.acc), msec(f.t)),
                  "A missed first shot gives the enemy a free shot back.");
    }
    if f.acc >= 0.85 && f.t > 850.0 {
        found.add(Skill::Flick, 0.5, "Accurate but slow to commit",
                  format!("{} accuracy, but {} a target.", pct(f.acc), msec(f.t)),
                  "You win the duels you take but lose the ones where the enemy is faster.");
    }
    let share = |n: u32| n as f64 / misses as f64;
    if misses >= 3 && share(f.over) >= 0.6 {
        found.add(Skill::Flick, 0.6, "You overshoot targets",
                  format!("{} of {misses} missed flicks went past the target.", f.over),
                  "Usually a sensitivity that is too high or a tense arm.");
    }
    if misses >= 3 && share(f.under) >= 0.6 {
        found.add(Skill::Flick, 0.6, "You stop short of targets",
                  format!("{} of {misses} missed flicks stopped before the target.", f.under),
                  "Often a sensitivity that is too low or a hesitant half-flick.");
    }
    if f.t != 0.0 && f.sd / f.t > 0.45 {
        found.add(Skill::Flick, 0.4, "Your flicks are inconsistent",
                  format!("Time a target varies by about {}.", msec(f.sd)),
                  "A reliable first shot comes from one repeatable motion, not from going faster.");
    }
}
