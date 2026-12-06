//! Ranks, skill names, the drill library and Aim Lab tasks: pure data, ported from the browser app's data.js.
use crate::model::Skill;

/// (min score, name, colour): aim ranks, not Valorant ranks.
pub const RANKS: [(u32, &str, &str); 9] = [
    (0, "Iron", "#7a7d80"),
    (200, "Bronze", "#a86b3c"),
    (350, "Silver", "#8e9aa6"),
    (500, "Gold", "#d19a1a"),
    (600, "Platinum", "#1f9e9a"),
    (700, "Diamond", "#7b61d1"),
    (800, "Ascendant", "#2e9b5a"),
    (880, "Immortal", "#b3263f"),
    (950, "Radiant", "#e0b42a"),
];

pub const AIMLAB_TASKS: [&str; 9] = [
    "Gridshot", "Sixshot", "Spidershot", "Microshot", "Strafetrack", "Circletrack", "Motionshot", "Reflexshot",
    "Detection",
];

/// Our own drills, by id.
pub const DRILLS: [(&str, &str); 4] =
    [("flick", "Flick drill"), ("precision", "Precision drill"), ("tracking", "Tracking drill"), ("peek", "Peek drill")];

pub fn drill_name(id: &str) -> &'static str {
    DRILLS.iter().find(|(k, _)| *k == id).map(|(_, n)| *n).unwrap_or("Drill")
}

impl Skill {
    pub const ALL: [Skill; 5] = [Skill::Flick, Skill::Precision, Skill::Tracking, Skill::Reaction, Skill::Placement];

    /// The id used in saved data ("flick", ...).
    pub fn key(self) -> &'static str {
        match self {
            Skill::Flick => "flick",
            Skill::Precision => "precision",
            Skill::Tracking => "tracking",
            Skill::Reaction => "reaction",
            Skill::Placement => "placement",
        }
    }

    pub fn name(self) -> &'static str {
        match self {
            Skill::Flick => "Flicking",
            Skill::Precision => "Precision",
            Skill::Tracking => "Tracking",
            Skill::Reaction => "Reaction",
            Skill::Placement => "Crosshair placement",
        }
    }
}

/// What fixes a skill: our drill, Aim Lab tasks, Valorant practice and the coach's cue.
#[derive(Debug, PartialEq, Eq)]
pub struct Drill {
    pub drill: &'static str,
    pub aimlab: &'static [&'static str],
    pub valorant: &'static str,
    pub cue: &'static str,
}

pub fn library(skill: Skill) -> &'static Drill {
    match skill {
        Skill::Flick => &Drill {
            drill: "flick",
            aimlab: &["Sixshot", "Spidershot"],
            valorant: "Range: bot practice on hard. Stop, flick, one shot, reset.",
            cue: "Snap to the target, then click. Never click while your hand is still moving.",
        },
        Skill::Precision => &Drill {
            drill: "precision",
            aimlab: &["Microshot", "Sixshot"],
            valorant: "Range: long-range bots with Vandal or Sheriff. Tap the head only.",
            cue: "Slow down for the last few pixels. Fingertips and wrist, not your arm.",
        },
        Skill::Tracking => &Drill {
            drill: "tracking",
            aimlab: &["Strafetrack", "Circletrack", "Motionshot"],
            valorant: "Deathmatch with Spectre or Phantom. Follow strafing enemies while spraying.",
            cue: "Match the target\u{2019}s speed and stay on it. Relax your grip.",
        },
        Skill::Reaction => &Drill {
            drill: "peek",
            aimlab: &["Reflexshot", "Detection"],
            valorant: "Deathmatch: hold one angle and react to whoever peeks it.",
            cue: "Pre-aim the angle so you only need a tiny move. React, don\u{2019}t search.",
        },
        Skill::Placement => &Drill {
            drill: "peek",
            aimlab: &["Sixshot"],
            valorant: "Custom game: walk each site with your crosshair at head height on every corner.",
            cue: "Head height, on the edge of every corner, before anyone appears.",
        },
    }
}
