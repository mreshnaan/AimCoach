// Plan tab: daily session built from the two weakest skills, week strip, 28-day streak.
import { $, esc, addDays, dayKey, today, parseDay, weekday } from './util.js';
import { SKILL_NAME, LIBRARY, DRILL_NAME, nextRank, drillScore } from './data.js';
import { S, save, latestTest, bestLog } from './store.js';
import { weakest } from './diagnose.js';

const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const SOURCE = { ac: 'Aim Coach', al: 'Aim Lab', va: 'Valorant' };
const AIMLAB_STEP = 1.05; // next target = best + 5%
const STREAK_DAYS = 28;

let shownDay = new Date();

function drillTarget(drill) {
  const t = latestTest();
  const next = nextRank(t ? drillScore(drill, t.skills) : 0);
  return next ? `Score ${next[0]}+ for ${next[1]}` : 'Hold Radiant';
}

function aimlabTarget(task) {
  const best = bestLog(task);
  return best
    ? `Target ${Math.round(best * AIMLAB_STEP).toLocaleString()} (best ${best.toLocaleString()})`
    : 'Log a run to set your target';
}

/** The session for a date. Mon/Wed/Fri: weakest skill, Tue/Thu: second weakest, Sat: mixed, Sun: re-test. */
export function planFor(date) {
  const [a, b] = weakest();
  const day = weekday(date);
  const blocks = [];
  const add = (id, src, name, mins, note, target = '') => blocks.push({ id, src, name, mins, note, target });

  if (day === 6) {
    add('r1', 'ac', 'Full assessment', 2, 'Re-test to see this week’s progress.', 'Beat last week’s aim score');
    add('r2', 'va', 'Rest', 0, 'No more aim work today. Play normally and notice your crosshair height.');
    return { title: 'Re-test day', focus: 'Re-test', blocks };
  }

  const focus = day === 1 || day === 3 ? b : a;
  const other = focus === a ? b : a;
  const F = LIBRARY[focus];
  const O = LIBRARY[other];
  const task = F.aimlab[day % F.aimlab.length];

  add('w1', 'al', 'Gridshot', 2, 'One run. Smooth and controlled, not fast.', aimlabTarget('Gridshot'));
  add('w2', 'ac', DRILL_NAME.flick, 1, 'One run to wake your hands up.', drillTarget('flick'));
  add('a1', 'ac', DRILL_NAME[F.drill], 2, `Two runs. ${F.cue}`, drillTarget(F.drill));
  add('a2', 'al', task, 5, 'Two runs. Accuracy first, then speed.', aimlabTarget(task));
  add('b1', 'al', O.aimlab[0], 3, 'One run to keep your other weakness moving.', aimlabTarget(O.aimlab[0]));
  if (day === 5) {
    add('v1', 'va', 'Deathmatch', 10, `One full Deathmatch. Only think about this: ${LIBRARY.placement.cue}`);
  } else {
    add('v1', 'va', 'Valorant practice', 8, F.valorant);
  }
  return { title: day === 5 ? 'Mixed day' : `Focus: ${SKILL_NAME[focus]}`, focus: day === 5 ? 'Mixed' : SKILL_NAME[focus], blocks };
}

const drillKey = (name) => (name === 'Full assessment' ? 'full' : Object.keys(DRILL_NAME).find((k) => DRILL_NAME[k] === name));

function blockHtml(b, done) {
  const startBtn = b.src === 'ac' && b.mins
    ? `<button class="btn btn-sm" data-go="${drillKey(b.name)}">Start drill</button>` : '';
  return `<div class="blk${done ? ' done' : ''}">
    <input type="checkbox" data-b="${b.id}" ${done ? 'checked' : ''} aria-label="Done: ${esc(b.name)}">
    <div class="t">${b.mins ? `${b.mins} min` : ''}</div>
    <div class="what">
      <div><span class="src ${b.src}">${SOURCE[b.src]}</span><b>${esc(b.name)}</b></div>
      <div class="small">${esc(b.note)}</div>
      ${b.target ? `<div class="small target">${esc(b.target)}</div>` : ''}
      ${startBtn}
    </div></div>`;
}

function currentStreak() {
  let n = 0;
  for (let i = 0; i < 365; i++) {
    const k = dayKey(addDays(new Date(), -i));
    if (S.done[k]?.length) n++;
    else if (i > 0) break;
  }
  return n;
}

function renderWeek(selectedKey) {
  const monday = addDays(new Date(), -weekday(new Date()));
  $('#days').innerHTML = DAY_NAMES.map((name, i) => {
    const d = addDays(monday, i);
    const k = dayKey(d);
    const tick = S.done[k]?.length ? ' ✓' : '';
    return `<button class="day${k === today() ? ' today' : ''}" aria-pressed="${k === selectedKey}" data-d="${k}">
      <b>${name}</b>${esc(planFor(d).focus)}${tick}</button>`;
  }).join('');
}

function renderStreak() {
  $('#streak').innerHTML = Array.from({ length: STREAK_DAYS }, (_, i) => {
    const k = dayKey(addDays(new Date(), i - STREAK_DAYS + 1));
    const n = S.done[k]?.length || 0;
    const fill = n ? ` style="background:color-mix(in srgb,var(--teal) ${30 + Math.min(n, 6) * 12}%,transparent)"` : '';
    return `<i title="${k}"${fill}></i>`;
  }).join('');
  const cutoff = addDays(new Date(), -STREAK_DAYS);
  const days = Object.keys(S.done).filter((k) => S.done[k].length && parseDay(k) > cutoff).length;
  const streak = currentStreak();
  $('#streakNote').textContent = `${days} training days in the last 4 weeks. Current streak: ${streak} day${streak === 1 ? '' : 's'}.`;
}

export function renderPlan() {
  const key = dayKey(shownDay);
  const plan = planFor(shownDay);
  const done = S.done[key] || [];
  const mins = plan.blocks.reduce((s, b) => s + b.mins, 0);
  const label = key === today() ? 'Today’s session' : DAY_NAMES[weekday(shownDay)];

  $('#planTitle').textContent = `${label} · ${plan.title}`;
  $('#planSub').textContent = `${mins ? `About ${mins} minutes. ` : ''}${done.length} of ${plan.blocks.length} done. `
    + `Built from your weakest skills: ${weakest().map((k) => SKILL_NAME[k]).join(' and ')}.`;
  $('#blocks').innerHTML = plan.blocks.map((b) => blockHtml(b, done.includes(b.id))).join('');
  renderWeek(key);
  renderStreak();
}

export function initPlan() {
  $('#blocks').addEventListener('change', (e) => {
    const id = e.target.dataset.b;
    if (!id) return;
    const k = dayKey(shownDay);
    const list = S.done[k] || [];
    S.done[k] = e.target.checked ? [...new Set([...list, id])] : list.filter((x) => x !== id);
    save();
  });
  $('#blocks').addEventListener('click', (e) => {
    const go = e.target.closest('[data-go]');
    if (!go) return;
    location.hash = 'train';
    document.dispatchEvent(new CustomEvent('rundrill', { detail: go.dataset.go }));
  });
  $('#days').addEventListener('click', (e) => {
    const d = e.target.closest('[data-d]');
    if (!d) return;
    shownDay = parseDay(d.dataset.d);
    renderPlan();
  });
}
