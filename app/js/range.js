// Train tab: the aim range. Runs drills, measures every shot, saves tests and drill scores.
import { $, mean, stdev, pct, msec, today } from './util.js';
import { RANKS, SKILLS, SKILL_NAME, DRILL_NAME, rankIndex, skillsFromRaw, overall } from './data.js';
import { S, save, leaveSample, latestTest } from './store.js';
import { readColours, drawBackground, drawTarget, drawPeek, drawHud, drawCrosshair } from './range-draw.js';

const PHASES = {
  flick: { label: 'Flick', seconds: 20, tip: 'Click each target as fast as you can. Accuracy matters more than speed.' },
  precision: { label: 'Precision', seconds: 20, tip: 'Small targets close together. Make small, controlled corrections.' },
  tracking: { label: 'Tracking', seconds: 20, tip: 'Keep your crosshair on the moving target. No clicking needed.' },
  peek: { label: 'Peek', count: 8, tip: 'Enemies peek from the wall edges. Rest your crosshair at head height on an edge, then click the head.' },
};
const FULL = ['flick', 'precision', 'tracking', 'peek'];
const PEEK_VISIBLE_MS = 1100;
const REF_HEIGHT = 600; // crosshair offsets are normalised to a 600 px tall range

let cv, ctx, col = {};
let W = 0, H = 0;
const mouse = { x: 0, y: 0 };
let run = null; // { mode, list, i, results, phase }

const minDim = () => Math.min(W, H);
const nextPeekAt = (now) => now + 900 + Math.random() * 1400;

function resize() {
  const r = cv.getBoundingClientRect();
  const dpr = devicePixelRatio || 1;
  W = r.width;
  H = r.height;
  cv.width = W * dpr;
  cv.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  col = readColours();
  if (!run?.phase) drawBackground(ctx, W, H, col);
}

// ---- overlay ----
function overlay(title, text, buttons = [], resultsHtml = '') {
  $('#ovT').textContent = title;
  $('#ovP').textContent = text;
  $('#ovR').innerHTML = resultsHtml;
  const box = $('#ovB');
  box.innerHTML = '';
  buttons.forEach(([label, onClick], i) => {
    const b = document.createElement('button');
    b.className = i === 0 ? 'btn pri' : 'btn';
    b.textContent = label;
    b.onclick = onClick;
    box.appendChild(b);
  });
  $('#ov').style.display = 'grid';
}

// ---- run flow ----
export function startRun(mode) {
  const list = mode === 'full' ? FULL : [mode];
  run = { mode, list, i: -1, results: {}, phase: null };
  nextPhase();
}

function nextPhase() {
  run.i++;
  if (run.i >= run.list.length) return finish();
  const k = run.list[run.i];
  const step = run.list.length > 1 ? `${run.i + 1} of ${run.list.length}: ` : '';
  overlay(`${step}${PHASES[k].label}`, PHASES[k].tip, [['Start', () => beginPhase(k)]]);
}

function beginPhase(k) {
  $('#ov').style.display = 'none';
  const now = performance.now();
  const p = { k, t0: now, last: now, hits: 0, shots: 0, times: [], over: 0, under: 0,
    on: 0, total: 0, peeks: 0, head: 0, body: 0, rts: [], offs: [], target: null };
  if (k === 'tracking') p.target = { x: W / 2, y: H * 0.45, r: minDim() * 0.035, vx: W * 0.35, turnAt: now + 600 };
  else if (k === 'peek') { p.state = 'wait'; p.at = now + 1200; }
  else spawnTarget(p);
  run.phase = p;
  requestAnimationFrame(tick);
}

function spawnTarget(p) {
  const r = p.k === 'flick' ? minDim() * 0.04 : minDim() * 0.019;
  const margin = r + 12;
  const prev = p.target;
  const rand = (lo, hi) => lo + Math.random() * (hi - lo);
  let x, y;
  for (let tries = 0; tries < 20; tries++) {
    if (p.k === 'precision' && prev) {
      const a = Math.random() * Math.PI * 2;
      const d = minDim() * rand(0.06, 0.18);
      x = Math.max(margin, Math.min(W - margin, prev.x + Math.cos(a) * d));
      y = Math.max(margin, Math.min(H - margin, prev.y + Math.sin(a) * d));
    } else {
      x = rand(margin, W - margin);
      y = rand(margin, H - margin);
    }
    if (!prev || p.k !== 'flick' || Math.hypot(x - prev.x, y - prev.y) >= W * 0.22) break;
  }
  p.target = { x, y, r, born: performance.now(), sx: mouse.x, sy: mouse.y };
}

function peekGeometry(p) {
  const floor = H * 0.82;
  const fh = H * 0.36;
  const hr = fh * 0.1;
  const wallX = p.side ? W * 0.66 : W * 0.34;
  const dir = p.side ? -1 : 1;
  const out = Math.min(1, (performance.now() - p.shown) / 110);
  return { floor, fh, hr, wallX, dir, cx: wallX + dir * hr * 1.6 * out - dir * hr * 0.2, hy: floor - fh + hr };
}

function updateTracking(p, now, dt, elapsed) {
  const t = p.target;
  if (now > t.turnAt) {
    t.vx = (Math.random() < 0.5 ? -1 : 1) * W * (0.22 + Math.random() * 0.33);
    t.turnAt = now + 300 + Math.random() * 900;
  }
  t.x += (t.vx * dt) / 1000;
  t.y = H * 0.45 + Math.sin(now / 700) * H * 0.08;
  if (t.x < t.r + 10 || t.x > W - t.r - 10) {
    t.vx *= -1;
    t.x = Math.max(t.r + 10, Math.min(W - t.r - 10, t.x));
  }
  if (elapsed > 1) { // ignore the first second while the player finds the target
    p.total += dt;
    if (Math.hypot(mouse.x - t.x, mouse.y - t.y) <= t.r) p.on += dt;
  }
}

/** Returns false when the peek phase is over. */
function updatePeek(p, now) {
  if (p.state === 'wait' && now >= p.at) {
    if (p.peeks >= PHASES.peek.count) return false;
    p.state = 'show';
    p.side = Math.random() < 0.5 ? 0 : 1;
    p.shown = now;
    p.offs.push(((mouse.y - peekGeometry(p).hy) * REF_HEIGHT) / H); // + = crosshair below the head
    p.peeks++;
  } else if (p.state === 'show' && now - p.shown > PEEK_VISIBLE_MS) {
    p.state = 'wait';
    p.at = nextPeekAt(now);
  }
  return true;
}

function tick(now) {
  const p = run?.phase;
  if (!p) return;
  const dt = Math.min(50, now - p.last);
  const elapsed = (now - p.t0) / 1000;
  p.last = now;
  if (p.k === 'tracking') updateTracking(p, now, dt, elapsed);
  if (p.k === 'peek' && !updatePeek(p, now)) return endPhase();
  if (p.k !== 'peek' && elapsed >= PHASES[p.k].seconds) return endPhase();
  draw(p, elapsed);
  requestAnimationFrame(tick);
}

function shoot() {
  const p = run?.phase;
  if (!p) return;
  const now = performance.now();
  if (p.k === 'flick' || p.k === 'precision') {
    p.shots++;
    const t = p.target;
    if (Math.hypot(mouse.x - t.x, mouse.y - t.y) <= t.r) {
      p.hits++;
      p.times.push(now - t.born);
      spawnTarget(p);
    } else {
      // project the miss onto the start->target line: past the target = overshoot
      const dx = t.x - t.sx, dy = t.y - t.sy;
      const len = Math.hypot(dx, dy) || 1;
      const along = ((mouse.x - t.sx) * dx + (mouse.y - t.sy) * dy) / len;
      if (along > len) p.over++; else p.under++;
    }
  } else if (p.k === 'peek' && p.state === 'show') {
    p.shots++;
    const g = peekGeometry(p);
    const head = Math.hypot(mouse.x - g.cx, mouse.y - g.hy) <= g.hr;
    const body = Math.abs(mouse.x - g.cx) <= g.hr * 1.5 && mouse.y > g.hy + g.hr * 0.8 && mouse.y < g.floor;
    if (head || body) {
      if (head) p.head++; else p.body++;
      p.rts.push(now - p.shown);
      p.state = 'wait';
      p.at = nextPeekAt(now);
      p.flash = { x: mouse.x, y: mouse.y, head, t: now };
    }
  }
}

function summarise(p) {
  if (p.k === 'tracking') return { on: p.total ? p.on / p.total : 0 };
  if (p.k === 'peek') {
    return { rt: mean(p.rts) || 900, head: p.head / (p.peeks || 1), offN: mean(p.offs),
      offAbs: mean(p.offs.map(Math.abs)), hits: p.head + p.body, peeks: p.peeks };
  }
  return { acc: p.shots ? p.hits / p.shots : 0, t: mean(p.times) || 1600, sd: stdev(p.times),
    over: p.over, under: p.under, hits: p.hits, shots: p.shots };
}

function endPhase() {
  const p = run.phase;
  run.results[p.k] = summarise(p);
  run.phase = null;
  drawBackground(ctx, W, H, col);
  nextPhase();
}

function finish() {
  const skills = skillsFromRaw(run.results);
  leaveSample();
  if (run.mode === 'full') finishTest(skills);
  else finishDrill(run.mode, skills);
}

function finishTest(skills) {
  const prev = latestTest();
  S.tests.push({ d: today(), skills, raw: run.results });
  save();
  const score = overall(skills);
  const tiles = SKILLS.map((k) => `<div><div class="small muted">${SKILL_NAME[k].split(' ')[0]}</div>
    <div class="num" style="color:${RANKS[rankIndex(skills[k])][2]}">${skills[k]}</div></div>`).join('');
  const change = prev ? overall(prev.skills) : null;
  overlay(`Aim rank: ${RANKS[rankIndex(score)][1]} (${score})`,
    change === null ? 'Your coach has written your report.' : `${score >= change ? 'Up' : 'Down'} ${Math.abs(score - change)} from your last test.`,
    [['See my coaching report', () => { location.hash = 'coach'; }], ['Run again', () => startRun('full')]], tiles);
}

function finishDrill(k, skills) {
  const score = k === 'peek' ? Math.round((skills.reaction + skills.placement) / 2) : skills[k];
  const best = Math.max(0, ...S.drills.filter((x) => x.drill === k).map((x) => x.score));
  S.drills.push({ d: today(), drill: k, score });
  save();
  const r = run.results[k];
  const detail = k === 'tracking' ? `On target ${pct(r.on)}`
    : k === 'peek' ? `Head ${pct(r.head)} · ${msec(r.rt)} · crosshair ${Math.round(Math.abs(r.offN))} px ${r.offN > 0 ? 'low' : 'high'}`
      : `${pct(r.acc)} accuracy · ${msec(r.t)} a target · ${r.over} over, ${r.under} short`;
  const record = best && score > best ? ' New best!' : best ? ` Best: ${best}.` : '';
  overlay(`${DRILL_NAME[k]}: ${score} (${RANKS[rankIndex(score)][1]})`, `${detail}.${record}`,
    [['Again', () => startRun(k)], ['Back to plan', () => { location.hash = 'plan'; }]]);
}

function draw(p, elapsed) {
  drawBackground(ctx, W, H, col);
  if (p.k === 'flick' || p.k === 'precision') drawTarget(ctx, p.target.x, p.target.y, p.target.r, col.red);
  if (p.k === 'tracking') {
    const t = p.target;
    drawTarget(ctx, t.x, t.y, t.r, Math.hypot(mouse.x - t.x, mouse.y - t.y) <= t.r ? col.teal : col.red);
  }
  if (p.k === 'peek') drawPeek(ctx, W, H, col, p, p.state === 'show' ? peekGeometry(p) : null);
  const info = p.k === 'tracking' ? `On target ${p.total ? pct(p.on / p.total) : '–'}`
    : p.k === 'peek' ? `Peek ${p.peeks}/${PHASES.peek.count} · head ${p.head}` : `Hits ${p.hits}/${p.shots}`;
  const clock = p.k === 'peek' ? '' : `${Math.max(0, PHASES[p.k].seconds - elapsed).toFixed(0)} s · `;
  drawHud(ctx, `${PHASES[p.k].label} · ${clock}${info}`, col);
  drawCrosshair(ctx, mouse.x, mouse.y, col);
}

function trackPointer(e) {
  const r = cv.getBoundingClientRect();
  mouse.x = e.clientX - r.left;
  mouse.y = e.clientY - r.top;
}

export function resizeRange() { if (cv) resize(); }

export function initRange() {
  cv = $('#cv');
  ctx = cv.getContext('2d');
  new ResizeObserver(resize).observe($('#arena'));
  cv.addEventListener('pointermove', trackPointer);
  cv.addEventListener('pointerdown', (e) => { if (e.button === 0) { trackPointer(e); shoot(); } });
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !run) return;
    run = null;
    drawBackground(ctx, W, H, col);
    overlay('Run stopped', 'Nothing was saved.', [['Full assessment', () => startRun('full')]]);
  });
  $('#modes').addEventListener('click', (e) => {
    const b = e.target.closest('[data-run]');
    if (b) startRun(b.dataset.run);
  });
  document.addEventListener('rundrill', (e) => setTimeout(() => startRun(e.detail), 50));
}
