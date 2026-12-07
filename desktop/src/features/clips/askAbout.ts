// A question for the AI coach about one video, built from its numbers only (no names, no video).
import { pct } from '@/lib/format';
import type { VideoReport } from '@/lib/types';

export function askAbout(r: VideoReport): string {
  const won = r.fights.filter((f) => f.outcome === 'won').length;
  const lost = r.fights.filter((f) => f.outcome === 'lost').length;
  const lines = [
    `I analysed one of my Valorant videos (${Math.round(r.duration)} s).`,
    `Kills ${r.kills} (${r.headshots} headshots), deaths ${r.deaths}, bullets fired ${r.shots}.`,
    `Fights: ${r.fights.length} (won ${won}, lost ${lost}).`,
  ];
  if (r.habits.moving !== null) lines.push(`Bullets fired while moving: ${pct(r.habits.moving)}.`);
  if (r.habits.spraying !== null) lines.push(`Bullets fired deep into a spray: ${pct(r.habits.spraying)}.`);
  if (r.mistakes.length) lines.push(`The app flagged: ${r.mistakes.map((m) => `${m.title} (${m.detail})`).join('; ')}.`);
  lines.push('What should I work on first, and how should I practise it this week?');
  return lines.join('\n');
}
