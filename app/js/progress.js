// Progress tab: aim-score chart over rank bands, test history, Aim Lab log.
import { $, esc, today, parseDay } from './util.js';
import { RANKS, SKILLS, SKILL_NAME, AIMLAB_TASKS, rankOf, overall } from './data.js';
import { S, save, leaveSample, bestLog } from './store.js';

const HISTORY_ROWS = 8;
const LOG_ROWS = 10;
const svg = () => $('#chartSvg');

export function drawChart() {
  const el = svg();
  const W = el.clientWidth;
  const H = el.clientHeight;
  if (!W) return;
  const tests = S.tests;
  const narrow = W < 520;
  const m = { l: 44, r: narrow ? 14 : 92, t: 14, b: 30 };
  const y = (v) => m.t + (H - m.t - m.b) * (1 - v / 1000);
  const x = (i) => (tests.length < 2 ? (m.l + W - m.r) / 2 : m.l + ((W - m.l - m.r) * i) / (tests.length - 1));
  let h = '';

  RANKS.forEach(([min, name, colour], i) => {
    const top = RANKS[i + 1] ? RANKS[i + 1][0] : 1000;
    h += `<rect x="${m.l}" y="${y(top)}" width="${W - m.l - m.r}" height="${y(min) - y(top)}" fill="${colour}" opacity="${i % 2 ? 0.1 : 0.17}"/>`;
    if (!narrow && y(min) - y(top) > 13) h += `<text x="${W - m.r + 8}" y="${(y(min) + y(top)) / 2 + 4}">${name}</text>`;
  });
  for (const v of [0, 250, 500, 750, 1000]) h += `<text x="${m.l - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;

  if (!tests.length) {
    el.innerHTML = `${h}<text x="${W / 2}" y="${H / 2}" text-anchor="middle">Take the full assessment to start your chart</text>`;
    return;
  }
  const pts = tests.map((t, i) => [x(i), y(overall(t.skills))]);
  h += `<polyline points="${pts.map((p) => p.join(',')).join(' ')}" fill="none" stroke="var(--red)" stroke-width="3" stroke-linejoin="round"/>`;
  const every = Math.ceil(tests.length / 6);
  tests.forEach((t, i) => {
    h += `<circle cx="${pts[i][0]}" cy="${pts[i][1]}" r="6" fill="var(--panel)" stroke="var(--red)" stroke-width="3"/>`;
    if (tests.length <= 8 || i === tests.length - 1 || i % every === 0) {
      h += `<text x="${pts[i][0]}" y="${H - 8}" text-anchor="middle">${esc(t.d.slice(5))}</text>`;
    }
  });
  const [lx, ly] = pts[pts.length - 1];
  h += `<text x="${lx}" y="${ly - 14}" text-anchor="${tests.length > 1 ? 'end' : 'middle'}" class="chart-last">${overall(tests[tests.length - 1].skills)}</text>`;
  el.innerHTML = h;
}

function renderTitle() {
  const t = S.tests;
  if (t.length < 2) { $('#progTitle').textContent = 'Aim score over time'; return; }
  const diff = overall(t[t.length - 1].skills) - overall(t[0].skills);
  const since = parseDay(t[0].d).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  $('#progTitle').textContent = `Aim score ${diff >= 0 ? 'up' : 'down'} ${Math.abs(diff)} points since ${since}`;
}

function renderHistory() {
  const head = `<thead><tr><th>Date</th>${SKILLS.map((k) => `<th class="n">${SKILL_NAME[k].split(' ')[0]}</th>`).join('')}<th class="n">Rank</th></tr></thead>`;
  const rows = S.tests.slice().reverse().slice(0, HISTORY_ROWS).map((t) => {
    const o = overall(t.skills);
    const [, name, colour] = rankOf(o);
    return `<tr><td>${esc(t.d.slice(5))}</td>${SKILLS.map((k) => `<td class="n">${t.skills[k] ?? '–'}</td>`).join('')}
      <td class="n rank-cell" style="color:${colour}">${name} ${o}</td></tr>`;
  }).join('');
  $('#hist').innerHTML = `${head}<tbody>${rows || '<tr><td colspan="7" class="muted">No tests yet.</td></tr>'}</tbody>`;
}

function renderBests() {
  const rows = AIMLAB_TASKS.filter((t) => S.logs.some((l) => l.task === t)).map((task) => {
    const runs = S.logs.filter((l) => l.task === task).sort((a, b) => (a.d < b.d ? -1 : 1));
    const first = runs[0].score;
    const best = Math.max(...runs.map((l) => l.score));
    const change = first ? (best - first) / first : 0;
    return `<tr><td>${task}</td><td class="n">${first.toLocaleString()}</td><td class="n">${best.toLocaleString()}</td>
      <td class="n ${change > 0 ? 'up' : 'muted'}">${change > 0 ? '+' : ''}${Math.round(change * 100)}%</td></tr>`;
  }).join('');
  $('#bests').innerHTML = `<thead><tr><th>Aim Lab task</th><th class="n">First</th><th class="n">Best</th><th class="n">Change</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="4" class="muted">No Aim Lab runs logged yet.</td></tr>'}</tbody>`;
}

function renderLogs() {
  const recent = S.logs.map((l, i) => ({ ...l, i })).sort((a, b) => (a.d < b.d ? 1 : -1)).slice(0, LOG_ROWS);
  const rows = recent.map((l) => `<tr><td>${esc(l.d.slice(5))}</td><td>${esc(l.task)}</td>
    <td class="n">${Number(l.score).toLocaleString()}</td>
    <td class="n"><button class="x" data-del="${l.i}" aria-label="Delete">×</button></td></tr>`).join('');
  $('#logs').innerHTML = `<tbody>${rows || '<tr><td class="muted">Nothing logged yet.</td></tr>'}</tbody>`;
}

export function renderProgress() {
  renderTitle();
  drawChart();
  renderHistory();
  renderBests();
  renderLogs();
}

function addLog() {
  const score = Number($('#lScore').value);
  if (!score || score < 0) { $('#lMsg').textContent = 'Enter a score first.'; return; }
  leaveSample();
  const task = $('#lTask').value;
  const prev = bestLog(task);
  S.logs.push({ d: $('#lDate').value || today(), task, score });
  $('#lScore').value = '';
  $('#lMsg').textContent = prev && score > prev
    ? `New best on ${task}, up ${(score - prev).toLocaleString()}.`
    : `Saved.${prev ? ` Best is ${prev.toLocaleString()}.` : ''}`;
  save();
}

export function initProgress() {
  $('#lTask').innerHTML = AIMLAB_TASKS.map((t) => `<option>${t}</option>`).join('');
  $('#lDate').value = today();
  $('#lAdd').addEventListener('click', addLog);
  $('#logs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-del]');
    if (!b) return;
    S.logs.splice(Number(b.dataset.del), 1);
    save();
  });
  new ResizeObserver(drawChart).observe(svg());
}
