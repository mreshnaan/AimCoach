// Coach tab: rank emblem, per-skill bars, written report, Valorant stats form.
import { $, esc, clamp01, parseDay } from './util.js';
import { RANKS, SKILLS, SKILL_NAME, LIBRARY, DRILL_NAME, rankIndex, overall } from './data.js';
import { S, save, latestTest } from './store.js';
import { diagnose, weakest } from './diagnose.js';

const MAX_MISTAKES = 4;

function hexagon(r) {
  return Array.from({ length: 6 }, (_, k) => {
    const a = (Math.PI / 3) * k - Math.PI / 2;
    return `${75 + r * Math.cos(a)},${83 + r * Math.sin(a)}`;
  }).join(' ');
}

function drawEmblem(score) {
  const i = rankIndex(score);
  const colour = RANKS[i][2];
  const lo = RANKS[i][0];
  const hi = RANKS[i + 1] ? RANKS[i + 1][0] : 1000;
  const progress = clamp01((score - lo) / (hi - lo || 1));
  const circ = 2 * Math.PI * 66;
  const chevrons = Array.from({ length: Math.min(i + 1, 5) }, (_, k) =>
    `<path d="M56 ${112 - k * 7} l19 -8 19 8" fill="none" stroke="#fff" stroke-width="3" stroke-opacity="${0.5 + k * 0.1}"/>`).join('');

  $('#emblem').innerHTML = `
    <defs><linearGradient id="eg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${colour}"/><stop offset="1" stop-color="${colour}" stop-opacity=".62"/>
    </linearGradient></defs>
    <circle cx="75" cy="83" r="66" fill="none" stroke="var(--line)" stroke-width="7"/>
    <circle cx="75" cy="83" r="66" fill="none" stroke="${colour}" stroke-width="7" stroke-linecap="round"
      stroke-dasharray="${circ * progress} ${circ}" transform="rotate(-90 75 83)"/>
    <polygon points="${hexagon(52)}" fill="url(#eg)"/>
    <polygon points="${hexagon(52)}" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="2"/>
    ${chevrons}
    <text x="75" y="84" text-anchor="middle" class="emblem-score">${score}</text>`;
}

function renderEmpty() {
  $('#rkName').textContent = 'Not ranked';
  $('#rkScore').textContent = '';
  $('#rkNext').textContent = 'Take the full assessment to get your rank.';
  $('#emblem').innerHTML = '';
  $('#skills').innerHTML = '';
  $('#finding').textContent = 'Take the aim test to start';
  $('#testWhen').textContent = '';
  $('#report').innerHTML = '<p>The full assessment takes about 90 seconds. Your coach will then explain your mistakes and build your plan.</p>';
}

function renderRank(test) {
  const score = overall(test.skills);
  const i = rankIndex(score);
  drawEmblem(score);
  $('#rkName').textContent = RANKS[i][1];
  $('#rkName').style.color = RANKS[i][2];
  $('#rkScore').textContent = `Aim score ${score} / 1000`;
  $('#rkNext').textContent = RANKS[i + 1] ? `${RANKS[i + 1][0] - score} points to ${RANKS[i + 1][1]}` : 'Top tier';
  $('#skills').innerHTML = SKILLS.map((k) => {
    const v = test.skills[k] ?? 0;
    const [, name, colour] = RANKS[rankIndex(v)];
    return `<div class="sk"><span>${SKILL_NAME[k]}</span>
      <div class="bar"><i style="width:${v / 10}%;background:${colour}"></i></div>
      <b style="color:${colour}">${name} · ${v}</b></div>`;
  }).join('');
}

function mistakeHtml(m, first) {
  const lib = m.skill && LIBRARY[m.skill];
  const fixes = lib ? `
    <p class="cue">“${esc(lib.cue)}”</p>
    <div class="chips">
      <span class="chip ac">Aim Coach: ${DRILL_NAME[lib.drill]}</span>
      ${lib.aimlab.map((a) => `<span class="chip al">Aim Lab: ${a}</span>`).join('')}
      <span class="chip va">Valorant: ${esc(lib.valorant.split(':')[0])}</span>
    </div>` : '';
  return `<div class="mist">
    <h3>${esc(m.title)}${first && m.skill ? '<span>Fix first</span>' : ''}</h3>
    <p><b>What I saw:</b> ${esc(m.saw)}</p>
    <p class="muted">${esc(m.why)}</p>${fixes}</div>`;
}

export function renderCoach() {
  $('#sampleNote').hidden = !S.sample;
  const test = latestTest();
  if (!test) return renderEmpty();
  renderRank(test);

  const mistakes = diagnose();
  const clean = { skill: null, title: 'Clean test', saw: 'Nothing stood out as a clear weakness.',
    why: 'Keep the routine and push your weakest skill toward the next rank.' };
  $('#finding').textContent = mistakes[0]?.skill
    ? `${SKILL_NAME[weakest()[0]]} is holding you back`
    : 'No big mistakes. Time to sharpen.';
  const when = parseDay(test.d).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  $('#testWhen').textContent = `Based on your test on ${when}${S.val?.hs ? ' and your match stats' : ''}.`;
  $('#report').innerHTML = (mistakes.length ? mistakes.slice(0, MAX_MISTAKES) : [clean])
    .map((m, n) => mistakeHtml(m, n === 0)).join('');
}

// ---- Valorant stats form ----
const FIELDS = [['vRank', 'rank'], ['vHs', 'hs'], ['vAdr', 'adr'], ['vKd', 'kd'], ['vDpi', 'dpi'], ['vSens', 'sens']];

export function fillStatsForm() {
  const v = S.val || {};
  for (const [id, key] of FIELDS) $(`#${id}`).value = v[key] ?? '';
  const edpi = v.dpi * v.sens;
  $('#edpi').textContent = edpi
    ? `eDPI ${Math.round(edpi)} (DPI × sens). Most pros play around 200 to 400.`
    : 'Enter DPI and sensitivity to see your eDPI.';
}

export function initCoach() {
  $('#vRank').innerHTML = '<option value="">Not set</option>' + RANKS.map((r) => `<option>${r[1]}</option>`).join('');
  for (const [id, key] of FIELDS) {
    $(`#${id}`).addEventListener('change', (e) => {
      const value = e.target.value;
      S.val = S.val || {};
      S.val[key] = key === 'rank' || value === '' ? value : Number(value);
      save();
    });
  }
}
