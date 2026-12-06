import { addDays, dayKey, parseDay, shortDate, weekday } from '@/lib/dates';

describe('dates', () => {
  it('uses local dates', () => {
    const d = new Date(2026, 11, 7, 23, 59); // late evening must stay the same day
    expect(dayKey(d)).toBe('2026-12-07');
    expect(dayKey(parseDay('2026-12-07'))).toBe('2026-12-07');
  });

  it('counts weekdays from Monday', () => {
    expect(weekday(parseDay('2026-12-07'))).toBe(0);
    expect(weekday(parseDay('2026-12-13'))).toBe(6);
  });

  it('moves across months', () => {
    expect(dayKey(addDays(parseDay('2026-12-30'), 3))).toBe('2027-01-02');
    expect(shortDate('2026-12-07')).toBe('7 Dec');
  });
});
