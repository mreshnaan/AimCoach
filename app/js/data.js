// Ranks, skills, drill library and scoring. Pure data and pure functions.
import { clamp01, mean } from './util.js';

/** [min score, name, colour] — aim ranks, not Valorant ranks. */
export const RANKS = [
  [0, 'Iron', '#7a7d80'],
  [200, 'Bronze', '#a86b3c'],
  [350, 'Silver', '#8e9aa6'],
  [500, 'Gold', '#d19a1a'],
  [600, 'Platinum', '#1f9e9a'],
  [700, 'Diamond', '#7b61d1'],
  [800, 'Ascendant', '#2e9b5a'],
  [880, 'Immortal', '#b3263f'],
  [950, 'Radiant', '#e0b42a'],
];

export const rankIndex = (score) => {
  let i = 0;
  RANKS.forEach((r, j) => { if (score >= r[0]) i = j; });
  return i;
};
export const rankOf = (score) => RANKS[rankIndex(score)];
export const nextRank = (score) => RANKS[rankIndex(score) + 1] || null;

export const SKILLS = ['flick', 'precision', 'tracking', 'reaction', 'placement'];
export const SKILL_NAME = {
  flick: 'Flicking',
  precision: 'Precision',
  tracking: 'Tracking',
  reaction: 'Reaction',
  placement: 'Crosshair placement',
};

export const AIMLAB_TASKS = [
  'Gridshot', 'Sixshot', 'Spidershot', 'Microshot', 'Strafetrack',
  'Circletrack', 'Motionshot', 'Reflexshot', 'Detection',
];

export const DRILL_NAME = {
  flick: 'Flick drill',
  precision: 'Precision drill',
  tracking: 'Tracking drill',
  peek: 'Peek drill',
};

/** What fixes each skill: our drill, Aim Lab tasks, Valorant practice, and the coach's cue. */
export const LIBRARY = {
  flick: {
    drill: 'flick',
    aimlab: ['Sixshot', 'Spidershot'],
    valorant: 'Range: bot practice on hard. Stop, flick, one shot, reset.',
    cue: 'Snap to the target, then click. Never click while your hand is still moving.',
  },
  precision: {
    drill: 'precision',
    aimlab: ['Microshot', 'Sixshot'],
    valorant: 'Range: long-range bots with Vandal or Sheriff. Tap the head only.',
    cue: 'Slow down for the last few pixels. Fingertips and wrist, not your arm.',
  },
  tracking: {
    drill: 'tracking',
    aimlab: ['Strafetrack', 'Circletrack', 'Motionshot'],
    valorant: 'Deathmatch with Spectre or Phantom. Follow strafing enemies while spraying.',
    cue: 'Match the target’s speed and stay on it. Relax your grip.',
  },
  reaction: {
    drill: 'peek',
    aimlab: ['Reflexshot', 'Detection'],
    valorant: 'Deathmatch: hold one angle and react to whoever peeks it.',
    cue: 'Pre-aim the angle so you only need a tiny move. React, don’t search.',
  },
  placement: {
    drill: 'peek',
    aimlab: ['Sixshot'],
    valorant: 'Custom game: walk each site with your crosshair at head height on every corner.',
    cue: 'Head height, on the edge of every corner, before anyone appears.',
  },
};

/** Raw drill measurements -> 0..1000 skill scores. Calibration is a first estimate. */
const SCORE = {
  flick: (r) => 1000 * (0.55 * clamp01((r.acc - 0.4) / 0.55) + 0.45 * clamp01((1100 - r.t) / 700)),
  precision: (r) => 1000 * (0.55 * clamp01((r.acc - 0.35) / 0.6) + 0.45 * clamp01((1400 - r.t) / 800)),
  tracking: (r) => 1000 * clamp01((r.on - 0.15) / 0.7),
  reaction: (r) => 1000 * clamp01((600 - r.rt) / 350),
  placement: (r) => 1000 * (0.5 * clamp01((110 - r.offAbs) / 95) + 0.5 * r.head),
};

export function skillsFromRaw(raw) {
  const s = {};
  if (raw.flick) s.flick = SCORE.flick(raw.flick);
  if (raw.precision) s.precision = SCORE.precision(raw.precision);
  if (raw.tracking) s.tracking = SCORE.tracking(raw.tracking);
  if (raw.peek) {
    s.reaction = SCORE.reaction(raw.peek);
    s.placement = SCORE.placement(raw.peek);
  }
  for (const k in s) s[k] = Math.round(s[k]);
  return s;
}

export const overall = (skills) => Math.round(mean(SKILLS.map((k) => skills[k] || 0)));

/** A drill's score: the peek drill covers two skills. */
export const drillScore = (drill, skills) =>
  drill === 'peek' ? Math.round(((skills.reaction || 0) + (skills.placement || 0)) / 2) : skills[drill] || 0;
