import { BUILT_IN, parsePack } from '@/features/range/engine/weapons';

describe('weapon pack', () => {
  it('falls back to the built-in rifle', () => {
    expect(parsePack(null)).toEqual({ guns: [BUILT_IN], rules: { movement: null, eye: null, armor: null }, hitSounds: [], range: { sky: null, spawnSound: null, headshots: [] }, imported: false });
  });

  it('orders guns and marks semi-automatics', () => {
    const g = (name: string) => ({ name, model: 'view', stability: BUILT_IN.stability });
    const pack = parsePack({ guns: { sheriff: g('Sheriff'), vandal: g('Vandal') }, hitSounds: ['head-1.ogg'] });
    expect(pack.guns.map((x) => [x.id, x.auto])).toEqual([['vandal', true], ['sheriff', false]]);
    expect(pack.imported).toBe(true);
    expect(pack.range).toEqual({ sky: null, spawnSound: null, headshots: [] });
    expect(parsePack({ guns: { vandal: g('Vandal') }, range: { sky: 'sky.jpg' } }).range.sky).toBe('sky.jpg');
  });
});
