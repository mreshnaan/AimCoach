// Riot Client match helpers.
import type { RiotMatch } from '@/lib/types';

const MODES: Record<string, string> = {
  competitive: 'Competitive', unrated: 'Unrated', swiftplay: 'Swiftplay', spikerush: 'Spike Rush',
  deathmatch: 'Deathmatch', hurm: 'Team Deathmatch', ggteam: 'Escalation', premier: 'Premier', custom: 'Custom',
};

export const modeName = (mode: string): string => MODES[mode] ?? mode;

/** Average damage per round. */
export const adr = (m: RiotMatch): number | null => (m.rounds ? Math.round(m.damage / m.rounds) : null);

/** Share of hits that were headshots, 0..1. */
export function headshotRate(m: Pick<RiotMatch, 'headshots' | 'bodyshots' | 'legshots'>): number | null {
  const hits = m.headshots + m.bodyshots + m.legshots;
  return hits ? m.headshots / hits : null;
}

/** "12 W – 8 L" over a list of matches. */
export function record(matches: RiotMatch[]): string {
  const wins = matches.filter((m) => m.won).length;
  return `${wins} W – ${matches.length - wins} L`;
}
