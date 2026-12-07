import { damageAt, fresh, HEAVY, hurt, type DamageTable } from '@/features/range/engine/damage';

const PHANTOM_LIKE: DamageTable = [
  { startMeters: 0, endMeters: 20, head: 156, body: 39, legs: 33 },
  { startMeters: 20, endMeters: 50, head: 140, body: 35, legs: 30 },
];

describe('damage', () => {
  it('drops off with distance and keeps the last band beyond it', () => {
    expect(damageAt(PHANTOM_LIKE, 'head', 5)).toBe(156);
    expect(damageAt(PHANTOM_LIKE, 'head', 25)).toBe(140);
    expect(damageAt(PHANTOM_LIKE, 'legs', 80)).toBe(30);
  });

  it('heavy armour soaks two thirds of a hit until it runs out', () => {
    const v = fresh(HEAVY);
    hurt(v, HEAVY, 40);
    expect(v.armor).toBeCloseTo(50 - 26.4);
    expect(v.health).toBeCloseTo(100 - 13.6);
    for (let i = 0; i < 3; i++) hurt(v, HEAVY, 40);
    expect(v.health).toBeLessThanOrEqual(0);
  });

  it('a 140 headshot does not kill through heavy armour, a 156 one does', () => {
    const a = fresh(HEAVY);
    hurt(a, HEAVY, 140);
    expect(a.health).toBeGreaterThan(0);
    const b = fresh(HEAVY);
    hurt(b, HEAVY, 156);
    expect(b.health).toBeLessThanOrEqual(0);
  });
});
