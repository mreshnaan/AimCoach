// App state: one plain object, saved to localStorage and (when available) the viewer's private db doc.
// Every change goes through save(), which fires a 'statechange' event the views listen to.
import { sampleState, emptyState } from './sample.js';

const KEY = 'aimcoach.v1';
const WRITE_DELAY_MS = 800;

export let S = loadLocal() || sampleState();

let docRef = null;
let writing = false;
let pending = false;
let timer = null;

function loadLocal() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    return s && s.v ? s : null;
  } catch {
    return null;
  }
}

function saveLocal() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* storage may be blocked */ }
}

const notify = () => document.dispatchEvent(new Event('statechange'));

/** Call after every change to S. Local save is immediate, the db write is debounced. */
export function save() {
  S.upd = Date.now();
  saveLocal();
  clearTimeout(timer);
  timer = setTimeout(flush, WRITE_DELAY_MS);
  notify();
}

async function flush() {
  if (!docRef) return;
  if (writing) { pending = true; return; }
  writing = true;
  try { await docRef.set({ json: JSON.stringify(S) }); } catch { /* offline or not permitted */ }
  writing = false;
  if (pending) { pending = false; flush(); }
}

/** Drop the sample player before the viewer's first real data. */
export function leaveSample() {
  if (S.sample) S = emptyState();
}

export const latestTest = () => (S.tests.length ? S.tests[S.tests.length - 1] : null);

export function bestLog(task) {
  const scores = S.logs.filter((l) => l.task === task).map((l) => l.score);
  return scores.length ? Math.max(...scores) : 0;
}

/** Connect the per-viewer db doc; the newer of local and remote wins. */
export async function connectDb(claude) {
  const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]);
  if (!db || !user) return;
  const id = await user.id();
  if (!id) return;
  docRef = db.doc(`data/users/${id}/aimcoach`);
  const snap = await docRef.get();
  if (!snap.exists) {
    if (!S.sample) flush();
    return;
  }
  try {
    const remote = JSON.parse(snap.data().json);
    if (remote?.v && (remote.upd || 0) >= (S.upd || 0)) {
      S = remote;
      saveLocal();
      notify();
    } else if (!S.sample) {
      flush();
    }
  } catch { /* ignore a malformed doc */ }
}
