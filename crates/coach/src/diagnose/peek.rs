//! Peek drill mistakes: crosshair height, headshot share, reaction time.
use super::Found;
use crate::model::{PeekStats, Skill};
use crate::score::js_round;
use crate::text::{msec, pct};

pub(super) fn mistakes(k: &PeekStats, found: &mut Found) {
    if k.off_n > 30.0 {
        found.add(Skill::Placement, 0.9, "Your crosshair sits below head height",
                  format!("When enemies appeared, your crosshair was about {} px below their head.", js_round(k.off_n)),
                  "You have to move up before every shot. This is the most common habit holding players back.");
    }
    if k.off_n < -30.0 {
        found.add(Skill::Placement, 0.7, "Your crosshair sits above head height",
                  format!("When enemies appeared, your crosshair was about {} px above their head.", js_round(-k.off_n)),
                  "You waste time pulling down onto the head.");
    }
    if k.head < 0.5 {
        found.add(Skill::Placement, 0.7, "Not enough headshots", format!("{} of peeks ended in a headshot.", pct(k.head)),
                  "A Vandal headshot kills in one bullet. Body shots need several.");
    }
    if k.rt > 450.0 {
        found.add(Skill::Reaction, 0.6, "You react late to peeks", format!("Average time to hit: {}.", msec(k.rt)),
                  "This includes moving to the target, so better crosshair placement makes it faster too.");
    }
}
