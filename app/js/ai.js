// Ask coach tab + "talk it through" on the Coach tab. Uses Claude when the page can, written advice otherwise.
import { $, esc } from './util.js';
import { RANKS, SKILL_NAME, LIBRARY, DRILL_NAME, AIMLAB_TASKS, rankIndex, overall } from './data.js';
import { S, latestTest, bestLog } from './store.js';
import { diagnose, weakest } from './diagnose.js';
import { planFor } from './plan.js';

const HISTORY_TURNS = 10;
const QUICK = [
  'Why do I miss my first shot?',
  'Build me a 15-minute warm-up',
  'How do I fix my crosshair placement?',
  'Is my sensitivity right?',
];
const SYSTEM = `You are a personal Valorant aim coach talking one-to-one with your student, like a real human coach in a session.
Be direct, warm and specific. Always use the student's own numbers. Explain the mistake, why it loses fights in Valorant, and exactly what to do.
Recommend from three sources: Aim Coach drills (Flick, Precision, Tracking, Peek), Aim Lab tasks (${AIMLAB_TASKS.join(', ')}) and Valorant practice (Range, Deathmatch, custom games).
Give one clear cue to think about. Aim rank (Iron to Radiant here) measures aim only: never promise a Valorant rank.
Keep answers under 180 words unless asked for more. Plain text only: short paragraphs and lines starting with "- ". No markdown headings or bold.`;

let sample = null;
let history = [];

function studentData() {
  const t = latestTest();
  const v = S.val || {};
  return JSON.stringify({
    latestTest: t && { date: t.d, skills: t.skills, aimScore: overall(t.skills),
      aimRank: RANKS[rankIndex(overall(t.skills))][1], raw: t.raw },
    previousScores: S.tests.slice(-6).map((x) => ({ date: x.d, aimScore: overall(x.skills) })),
    mistakes: diagnose().map((m) => ({ title: m.title, saw: m.saw })),
    weakest: weakest(),
    valorantStats: v,
    eDPI: v.dpi * v.sens || null,
    aimLabBests: Object.fromEntries(AIMLAB_TASKS.filter(bestLog).map((t) => [t, bestLog(t)])),
    todaysPlan: planFor(new Date()).blocks.map((b) => `${b.name} ${b.mins}min`),
  });
}

async function ask(question, out) {
  out.textContent = 'Thinking…';
  const messages = [
    { role: 'user', content: `${SYSTEM}\n\nReply "ok".` },
    { role: 'assistant', content: 'ok' },
    ...history,
    { role: 'user', content: `Student data (JSON): ${studentData()}\n\n${question}` },
  ];
  try {
    const r = await sample(messages, { cache: false, onText: ({ text }) => { out.textContent = text; } });
    out.textContent = r.text;
    history = [...history, { role: 'user', content: question }, { role: 'assistant', content: r.text }].slice(-HISTORY_TURNS);
  } catch (e) {
    out.textContent = e?.code === 'rate_limited'
      ? 'The coach needs a short break. Try again in a minute.'
      : 'The coach couldn’t answer right now. Your written report still applies.';
  }
}

function writtenAdvice() {
  const top = diagnose()[0];
  const skill = weakest()[0];
  const lib = LIBRARY[skill];
  return `The live coach isn't available here, so here is your written advice.

Your biggest issue: ${(top ? top.title : SKILL_NAME[skill]).toLowerCase()}.
${top ? top.saw : ''}

This week:
- ${DRILL_NAME[lib.drill]}, 2 runs a day
- Aim Lab: ${lib.aimlab.join(', ')}
- ${lib.valorant}

Cue: ${lib.cue}`;
}

function bubble(cls, text) {
  const el = document.createElement('div');
  el.className = `msg ${cls}`;
  el.textContent = text;
  $('#chat').appendChild(el);
  return el;
}

function say(question) {
  bubble('me', question);
  const reply = bubble('co', '');
  const chat = $('#chat');
  chat.scrollTop = chat.scrollHeight;
  if (!sample) { reply.textContent = writtenAdvice(); return; }
  ask(question, reply).then(() => { chat.scrollTop = chat.scrollHeight; });
}

export function initAi(claude) {
  $('#quick').innerHTML = QUICK.map((q) => `<button class="btn" data-q="${esc(q)}">${esc(q)}</button>`).join('');
  $('#quick').addEventListener('click', (e) => {
    const b = e.target.closest('[data-q]');
    if (b) say(b.dataset.q);
  });
  $('#askF').addEventListener('submit', (e) => {
    e.preventDefault();
    const q = $('#askIn').value.trim();
    if (!q) return;
    $('#askIn').value = '';
    say(q);
  });
  $('#aiReview').addEventListener('click', () => {
    const out = $('#aiOut');
    out.style.display = 'block';
    ask('Run my coaching session: my biggest mistake, why, what we do about it this week, and the one cue for my next match.', out);
  });
  bubble('co', 'Hi, I’m your aim coach. I’ve read your latest test. Ask me anything about your aim, or tap a question above.');

  claude?.use?.('sample').then((s) => {
    if (s) { sample = s; $('#aiReview').hidden = false; }
    else $('#askSub').textContent = 'The live coach isn’t available here. You’ll get written advice from your report instead.';
  }).catch(() => {});
}
