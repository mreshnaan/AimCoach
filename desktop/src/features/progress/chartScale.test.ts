import { chartLayout, nearestIndex, showDateLabel } from '@/features/progress/chartScale';

describe('chart scale', () => {
  const l = chartLayout(644, 300, 5); // plot from x=44 to x=552, step 127

  it('maps scores and tests to pixels', () => {
    expect(l.y(1000)).toBe(14);
    expect(l.y(0)).toBe(270);
    expect(l.x(0)).toBe(44);
    expect(l.x(4)).toBe(552);
    expect(chartLayout(644, 300, 1).x(0)).toBe(298); // a single test sits in the middle
  });

  it('snaps the pointer to the nearest test', () => {
    expect(nearestIndex(0, l, 5)).toBe(0);
    expect(nearestIndex(44 + 127 * 1.4, l, 5)).toBe(1);
    expect(nearestIndex(44 + 127 * 1.6, l, 5)).toBe(2);
    expect(nearestIndex(9999, l, 5)).toBe(4);
  });

  it('thins date labels on long histories', () => {
    expect([0, 1, 2].every((i) => showDateLabel(i, 3))).toBe(true);
    expect(showDateLabel(1, 20)).toBe(false);
    expect(showDateLabel(19, 20)).toBe(true);
  });
});
