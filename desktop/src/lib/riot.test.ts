import { adr, headshotRate, modeName, record } from '@/lib/riot';
import type { RiotMatch } from '@/lib/types';

const m = (won: boolean): RiotMatch => ({
  matchId: 'x', startedMs: 0, mode: 'competitive', map: 'Ascent', agent: 'Jett', won, kills: 10, deaths: 12, assists: 3,
  rounds: 20, damage: 2400, headshots: 5, bodyshots: 40, legshots: 5, tier: 6, rank: 'Bronze 1',
});

describe('riot', () => {
  it('works out ADR, headshot rate and the record', () => {
    expect(adr(m(true))).toBe(120);
    expect(headshotRate(m(true))).toBe(0.1);
    expect(headshotRate({ headshots: 0, bodyshots: 0, legshots: 0 })).toBeNull();
    expect(record([m(true), m(false), m(true)])).toBe('2 W – 1 L');
  });

  it('names game modes', () => {
    expect(modeName('competitive')).toBe('Competitive');
    expect(modeName('newmode')).toBe('newmode');
  });
});
