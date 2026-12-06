import { clipTime } from '@/lib/clips';

describe('clipTime', () => {
  it('formats the recording time', () => {
    expect(clipTime('2026-12-07T20:15:03')).toBe('7 Dec, 20:15');
  });
});
