// Local dates as YYYY-MM-DD day keys (never toISOString, which is UTC).

const pad = (n: number) => String(n).padStart(2, '0');

export const dayKey = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = (): string => dayKey(new Date());

export const parseDay = (s: string): Date => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export const addDays = (d: Date, n: number): Date => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};

/** Monday = 0 ... Sunday = 6. */
export const weekday = (d: Date): number => (d.getDay() + 6) % 7;

export const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

/** "2026-12-07" -> "7 Dec". */
export const shortDate = (key: string): string =>
  parseDay(key).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
