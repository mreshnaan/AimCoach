import { clock, msec, pct, playTime, thousands } from '@/lib/format';

describe('format', () => {
  it('formats like the coach', () => {
    expect(pct(0.555)).toBe('56%');
    expect(msec(610.4)).toBe('610 ms');
    expect(thousands(78540)).toBe('78,540');
    expect(clock(12.5)).toBe('0:13');
    expect(clock(75)).toBe('1:15');
  });
});

describe('playTime', () => {
  it('shows hours and minutes', () => {
    expect(playTime(45 * 60)).toBe('45 min');
    expect(playTime(200 * 60)).toBe('3 h 20 min');
  });
});
