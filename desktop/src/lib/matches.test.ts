import { canRetry, kd, recorderLine } from '@/lib/matches';
import type { MatchRow, RecorderStatus } from '@/lib/types';

const status = (s: Partial<RecorderStatus>): RecorderStatus =>
  ({ source: 'recorder', gameRunning: false, recording: null, analysing: null, error: null, ...s });

describe('matches', () => {
  it('works out K/D', () => {
    expect(kd(18, 12)).toBe(1.5);
    expect(kd(4, 0)).toBe(4);
    expect(kd(0, 0)).toBeNull();
  });

  it('describes what the recorder is doing', () => {
    expect(recorderLine(status({ source: 'outplayed' }))).toMatch(/^Off/);
    expect(recorderLine(status({ recording: [1, '2026-12-07T20:00:00'] }))).toMatch(/^Recording/);
    expect(recorderLine(status({ analysing: 3 }))).toMatch(/^Analysing/);
    expect(recorderLine(status({}))).toMatch(/^Waiting/);
  });

  it('retries only failed matches that still have their video', () => {
    const m = { status: 'failed', video: 'C:/v.mp4' } as MatchRow;
    expect(canRetry(m)).toBe(true);
    expect(canRetry({ ...m, video: null })).toBe(false);
    expect(canRetry({ ...m, status: 'done' })).toBe(false);
  });
});
