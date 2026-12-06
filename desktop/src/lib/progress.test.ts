import { bests, recentLogs, scoreHeadline } from '@/lib/progress';
import type { LogRow, TestRow } from '@/lib/types';

const test = (d: string, overall: number): TestRow => ({ d, overall, skills: {} });
const log = (id: number, d: string, task: string, score: number): LogRow => ({ id, d, task, score });

describe('progress', () => {
  it('writes the headline from first to latest test', () => {
    expect(scoreHeadline([test('2026-11-17', 459)])).toBe('Aim score over time');
    expect(scoreHeadline([test('2026-11-17', 459), test('2026-12-04', 541)])).toBe('Aim score up 82 points since 17 Nov');
    expect(scoreHeadline([test('2026-11-17', 541), test('2026-12-04', 500)])).toBe('Aim score down 41 points since 17 Nov');
  });

  it('finds first and best per task, by date', () => {
    const logs = [log(3, '2026-12-02', 'Gridshot', 74800), log(1, '2026-11-19', 'Gridshot', 68500), log(2, '2026-11-26', 'Gridshot', 72300)];
    expect(bests(logs, ['Gridshot', 'Sixshot'])).toEqual([{ task: 'Gridshot', first: 68500, best: 74800, change: (74800 - 68500) / 68500 }]);
  });

  it('lists recent runs newest first', () => {
    const logs = [log(1, '2026-11-19', 'A', 1), log(2, '2026-12-02', 'B', 2), log(3, '2026-12-02', 'C', 3)];
    expect(recentLogs(logs, 2).map((l) => l.id)).toEqual([3, 2]);
  });
});
