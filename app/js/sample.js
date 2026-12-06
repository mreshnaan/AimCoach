// Sample player shown on first visit. Replaced by the viewer's own data on their first test or log.
import { addDays, dayKey } from './util.js';
import { skillsFromRaw } from './data.js';

export function sampleState() {
  const now = new Date();
  const day = (n) => dayKey(addDays(now, -n));
  const raw = {
    flick: { acc: 0.74, t: 610, sd: 240, over: 6, under: 2, hits: 31, shots: 42 },
    precision: { acc: 0.55, t: 980, sd: 300, over: 5, under: 4, hits: 17, shots: 31 },
    tracking: { on: 0.52 },
    peek: { rt: 395, head: 0.38, offN: 42, offAbs: 48, hits: 7, peeks: 8 },
  };

  const done = {};
  for (let i = 1; i < 20; i++) {
    if (i % 3 !== 2) done[day(i)] = ['w1', 'w2', 'a1', 'a2', 'b1'].slice(0, 2 + (i % 4));
  }

  const log = (n, task, score) => ({ d: day(n), task, score });

  return {
    v: 1,
    sample: true,
    upd: 0,
    tests: [
      { d: day(20), skills: { flick: 560, precision: 330, tracking: 450, reaction: 520, placement: 390 } },
      { d: day(12), skills: { flick: 610, precision: 380, tracking: 490, reaction: 560, placement: 450 } },
      { d: day(3), skills: skillsFromRaw(raw), raw },
    ],
    drills: [
      { d: day(2), drill: 'precision', score: 401 },
      { d: day(1), drill: 'peek', score: 540 },
    ],
    logs: [
      log(18, 'Gridshot', 68500), log(11, 'Gridshot', 72300), log(2, 'Gridshot', 74800),
      log(15, 'Microshot', 41200), log(4, 'Microshot', 44900),
      log(9, 'Strafetrack', 6100), log(1, 'Strafetrack', 6650),
    ],
    val: { rank: 'Gold', hs: 16, adr: 128, kd: 0.96, dpi: 800, sens: 0.52 },
    done,
  };
}

export const emptyState = () => ({ v: 1, sample: false, upd: 0, tests: [], drills: [], logs: [], val: {}, done: {} });
