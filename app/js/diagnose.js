// The coach's judgement: turn test measurements and match stats into ranked mistakes.
import { pct, msec } from './util.js';
import { RANKS, SKILLS, rankIndex, overall } from './data.js';
import { S, latestTest } from './store.js';

/** The two weakest skills from the latest test. */
export function weakest() {
  const t = latestTest();
  if (!t) return ['placement', 'precision'];
  return SKILLS.slice().sort((a, b) => (t.skills[a] ?? 0) - (t.skills[b] ?? 0)).slice(0, 2);
}

/** Mistakes, most important first: { skill, sev, title, saw, why }. */
export function diagnose() {
  const test = latestTest();
  if (!test) return [];
  const raw = test.raw || {};
  const out = [];
  const add = (skill, sev, title, saw, why) =>
    out.push({ skill, sev: sev + (1000 - (test.skills[skill] ?? 600)) / 2000, title, saw, why });

  flickMistakes(raw.flick, add);
  const p = raw.precision;
  if (p && p.acc < 0.65) {
    add('precision', 0.7, 'Small corrections are shaky', `Precision accuracy ${pct(p.acc)} on small targets.`,
      'One-taps and long-range duels are decided by the last few pixels.');
  }
  const t = raw.tracking;
  if (t && t.on < 0.5) {
    add('tracking', 0.7, 'You fall behind moving targets', `On target ${pct(t.on)} of the time.`,
      'Spraying at a strafing enemy needs your crosshair to follow, not chase.');
  }
  peekMistakes(raw.peek, add);
  matchMistakes(S.val || {}, add);
  rankGap(S.val || {}, overall(test.skills), out);
  return out.sort((a, b) => b.sev - a.sev);
}

function flickMistakes(f, add) {
  if (!f) return;
  const misses = f.over + f.under;
  if (f.acc < 0.7 && f.t < 700) {
    add('flick', 0.8, 'You shoot before you’re on target',
      `Flick accuracy ${pct(f.acc)} at ${msec(f.t)} a target. You click while your hand is still moving.`,
      'A missed first shot gives the enemy a free shot back.');
  }
  if (f.acc >= 0.85 && f.t > 850) {
    add('flick', 0.5, 'Accurate but slow to commit', `${pct(f.acc)} accuracy, but ${msec(f.t)} a target.`,
      'You win the duels you take but lose the ones where the enemy is faster.');
  }
  if (misses >= 3 && f.over / misses >= 0.6) {
    add('flick', 0.6, 'You overshoot targets', `${f.over} of ${misses} missed flicks went past the target.`,
      'Usually a sensitivity that is too high or a tense arm.');
  }
  if (misses >= 3 && f.under / misses >= 0.6) {
    add('flick', 0.6, 'You stop short of targets', `${f.under} of ${misses} missed flicks stopped before the target.`,
      'Often a sensitivity that is too low or a hesitant half-flick.');
  }
  if (f.t && f.sd / f.t > 0.45) {
    add('flick', 0.4, 'Your flicks are inconsistent', `Time a target varies by about ${msec(f.sd)}.`,
      'A reliable first shot comes from one repeatable motion, not from going faster.');
  }
}

function peekMistakes(k, add) {
  if (!k) return;
  if (k.offN > 30) {
    add('placement', 0.9, 'Your crosshair sits below head height',
      `When enemies appeared, your crosshair was about ${Math.round(k.offN)} px below their head.`,
      'You have to move up before every shot. This is the most common habit holding players back.');
  }
  if (k.offN < -30) {
    add('placement', 0.7, 'Your crosshair sits above head height',
      `When enemies appeared, your crosshair was about ${Math.round(-k.offN)} px above their head.`,
      'You waste time pulling down onto the head.');
  }
  if (k.head < 0.5) {
    add('placement', 0.7, 'Not enough headshots', `${pct(k.head)} of peeks ended in a headshot.`,
      'A Vandal headshot kills in one bullet. Body shots need several.');
  }
  if (k.rt > 450) {
    add('reaction', 0.6, 'You react late to peeks', `Average time to hit: ${msec(k.rt)}.`,
      'This includes moving to the target, so better crosshair placement makes it faster too.');
  }
}

function matchMistakes(v, add) {
  const hs = parseFloat(v.hs);
  const edpi = v.dpi * v.sens;
  if (hs && hs < 18) {
    add('placement', 0.65, 'Match headshot rate is low', `Your Valorant headshot rate is ${hs}%.`,
      'Players with good crosshair placement usually sit above 20 to 25%.');
  }
  if (edpi > 450) {
    add('flick', 0.55, 'Your sensitivity is high', `Your eDPI is ${Math.round(edpi)}.`,
      'Most pros play around 200 to 400 eDPI. High sensitivity makes small corrections and overshooting worse.');
  }
  if (edpi && edpi < 150) {
    add('tracking', 0.45, 'Your sensitivity is very low', `Your eDPI is ${Math.round(edpi)}.`,
      'Very low sensitivity can make you stop short and lose fast-moving targets.');
  }
}

function rankGap(v, score, out) {
  const played = RANKS.findIndex((r) => r[1] === v.rank);
  const aim = rankIndex(score);
  if (played < 0) return;
  if (aim > played + 1) {
    out.push({ skill: null, sev: 0.3, title: 'Your aim is ahead of your rank',
      saw: `Aim at ${RANKS[aim][1]} level, playing in ${v.rank}.`,
      why: 'Game sense, positioning and utility are probably holding you back more than aim. Keep the aim routine short and review your deaths.' });
  }
  if (aim < played - 1) {
    out.push({ skill: null, sev: 0.5, title: 'Your aim is behind your rank',
      saw: `Aim at ${RANKS[aim][1]} level, playing in ${v.rank}.`,
      why: 'Your game sense is carrying you. Aim training will pay off the most right now.' });
  }
}
