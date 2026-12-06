// Reference outputs of the JS coach on the sample player, for the Rust port's tests.
globalThis.localStorage = { getItem: () => null, setItem: () => {} };
globalThis.document = { dispatchEvent: () => {}, querySelector: () => null };
const base = 'file:///C:/Users/mresh/Desktop/AimCoach/app/js/';
const { skillsFromRaw, overall, rankIndex, RANKS } = await import(base + 'data.js');
const { S } = await import(base + 'store.js');
const { diagnose, weakest } = await import(base + 'diagnose.js');
const { planFor } = await import(base + 'plan.js');
const t = S.tests[S.tests.length - 1];
console.log(JSON.stringify({
  skills: t.skills, overall: overall(t.skills), rank: RANKS[rankIndex(overall(t.skills))][1],
  weakest: weakest(),
  mistakes: diagnose().map((m) => [m.skill, m.title, Math.round(m.sev * 1000) / 1000]),
  plan: [0, 1, 2, 3, 4, 5, 6].map((d) => { const x = planFor(new Date(2026, 11, 7 + d)); return [x.title, x.blocks.map((b) => b.name)]; }),
}, null, 1));
