// Small shared helpers: DOM, escaping, dates, maths.

export const $ = (sel) => document.querySelector(sel);

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);

export const clamp01 = (x) => Math.max(0, Math.min(1, x));
export const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
export const stdev = (a) => {
  const m = mean(a);
  return Math.sqrt(mean(a.map((x) => (x - m) ** 2)));
};

export const pct = (x) => `${Math.round(x * 100)}%`;
export const msec = (x) => `${Math.round(x)} ms`;

const pad = (n) => String(n).padStart(2, '0');

/** Local date as YYYY-MM-DD (never toISOString, which is UTC). */
export const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => dayKey(new Date());

export const addDays = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};

/** Parse YYYY-MM-DD as a local date. */
export const parseDay = (s) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/** Monday = 0 ... Sunday = 6. */
export const weekday = (d) => (d.getDay() + 6) % 7;
