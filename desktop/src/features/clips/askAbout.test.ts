import { askAbout } from '@/features/clips/askAbout';
import type { VideoReport } from '@/lib/types';

const report: VideoReport = {
  duration: 92.4, kills: 3, headshots: 1, deaths: 2, shots: 41,
  habits: { moving: 0.35, movingReadings: 12, spraying: 0.4, sprayReadings: 12 },
  fights: [
    { start: 3, end: 5, shots: 9, kills: 2, headshots: 1, died: false, outcome: 'won', moving: 0, longSpray: false, timeToKill: 0.8, notes: [] },
    { start: 40, end: 42, shots: 0, kills: 0, headshots: 0, died: true, outcome: 'lost', moving: null, longSpray: false, timeToKill: null, notes: [] },
  ],
  mistakes: [{ id: 'moving', title: 'Shooting while moving', detail: '35% of your bullets were fired while moving.', fix: '…', drills: ['bots'], weight: 0.35 }],
};

describe('askAbout', () => {
  it('sends the numbers and the flagged mistakes', () => {
    const q = askAbout(report);
    expect(q).toContain('Kills 3 (1 headshots), deaths 2, bullets fired 41.');
    expect(q).toContain('Fights: 2 (won 1, lost 1).');
    expect(q).toContain('while moving: 35%');
    expect(q).toContain('Shooting while moving (35% of your bullets');
  });
});
