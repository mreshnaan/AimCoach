import { curveAt, lines, recovered, type Curve } from '@/features/range/engine/curve';

describe('curve', () => {
  const c = lines([[0, 0], [2, 1], [4, 1]]);

  it('interpolates and clamps', () => {
    expect(curveAt(c, -1)).toBe(0);
    expect(curveAt(c, 1)).toBe(0.5);
    expect(curveAt(c, 9)).toBe(1);
  });

  it('follows Hermite tangents on cubic keys', () => {
    const cubic: Curve = [
      { t: 0, v: 0, interp: 'cubic', arrive: 0, leave: 0 },
      { t: 1, v: 1, interp: 'cubic', arrive: 0, leave: 0 },
    ];
    expect(curveAt(cubic, 0.5)).toBeCloseTo(0.5);
    expect(curveAt(cubic, 0.25)).toBeCloseTo(0.15625);
  });

  it('recovers spray progress over the recovery time', () => {
    const recovery = lines([[0, 0.5]]);
    expect(recovered(recovery, 4, 0)).toBe(4);
    expect(recovered(recovery, 4, 0.25)).toBe(2);
    expect(recovered(recovery, 4, 1)).toBe(0);
  });
});
