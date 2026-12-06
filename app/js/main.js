// Entry point: wires the views together, routes on the URL hash, re-renders on state changes.
import { $ } from './util.js';
import { connectDb } from './store.js';
import { initCoach, renderCoach, fillStatsForm } from './coach.js';
import { initPlan, renderPlan } from './plan.js';
import { initProgress, renderProgress, drawChart } from './progress.js';
import { initRange, resizeRange } from './range.js';
import { initAi } from './ai.js';

const VIEWS = ['coach', 'train', 'plan', 'progress', 'ask'];

function renderAll() {
  renderCoach();
  renderPlan();
  renderProgress();
  fillStatsForm();
}

function route() {
  const hash = location.hash.slice(1);
  const view = VIEWS.includes(hash) ? hash : 'coach';
  for (const v of VIEWS) $(`#v-${v}`).classList.toggle('on', v === view);
  document.querySelectorAll('#nav a').forEach((a) => a.toggleAttribute('aria-current', a.getAttribute('href') === `#${view}`));
  if (view === 'progress') requestAnimationFrame(drawChart);
  if (view === 'train') requestAnimationFrame(resizeRange);
}

initCoach();
initPlan();
initProgress();
initRange();
initAi(window.claude);

document.addEventListener('statechange', renderAll);
addEventListener('hashchange', route);
renderAll();
route();

if (window.claude?.use) connectDb(window.claude).catch(() => {});
