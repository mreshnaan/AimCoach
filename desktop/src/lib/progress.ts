// Progress summaries: the headline, personal bests per Aim Lab task, recent runs.
import { parseDay } from '@/lib/dates';
import type { LogRow, TestRow } from '@/lib/types';

/** "Aim score up 82 points since 17 Nov", or the plain title with fewer than two tests. */
export function scoreHeadline(tests: TestRow[]): string {
  if (tests.length < 2) return 'Aim score over time';
  const diff = tests[tests.length - 1].overall - tests[0].overall;
  const since = parseDay(tests[0].d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  return `Aim score ${diff >= 0 ? 'up' : 'down'} ${Math.abs(diff)} points since ${since}`;
}

export interface Best { task: string; first: number; best: number; change: number }

/** First and best score per task (tasks in `order`), and the change from first to best. */
export function bests(logs: LogRow[], order: string[]): Best[] {
  return order.flatMap((task) => {
    const runs = logs.filter((l) => l.task === task).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : a.id - b.id));
    if (!runs.length) return [];
    const first = runs[0].score;
    const best = Math.max(...runs.map((l) => l.score));
    return [{ task, first, best, change: first ? (best - first) / first : 0 }];
  });
}

/** Newest first. */
export const recentLogs = (logs: LogRow[], n: number): LogRow[] =>
  [...logs].sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : b.id - a.id)).slice(0, n);
