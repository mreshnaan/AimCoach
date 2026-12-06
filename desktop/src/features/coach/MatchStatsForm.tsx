// The player's Valorant numbers. The coach uses them with the aim test (headshot rate, eDPI, rank gap).
import { Panel } from '@/components/Panel';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { StatField } from '@/features/coach/StatField';
import type { MatchStats, Rank } from '@/lib/types';

type NumberKey = Exclude<keyof MatchStats, 'rank'>;

const FIELDS: { key: NumberKey; label: string; min: number; max: number; step?: number }[] = [
  { key: 'hs', label: 'Headshot %', min: 0, max: 100, step: 0.1 },
  { key: 'adr', label: 'ADR', min: 0, max: 400 },
  { key: 'kd', label: 'K/D', min: 0, max: 5, step: 0.01 },
  { key: 'dpi', label: 'Mouse DPI', min: 100, max: 32000 },
  { key: 'sens', label: 'In-game sens', min: 0.01, max: 10, step: 0.001 },
];

interface Props {
  stats: MatchStats;
  ranks: Rank[];
  onChange: (stats: MatchStats) => void;
}

export function MatchStatsForm({ stats, ranks, onChange }: Props) {
  const edpi = (stats.dpi ?? 0) * (stats.sens ?? 0);
  const items = [{ value: null, label: 'Not set' }, ...ranks.map((r) => ({ value: r.name, label: r.name }))];
  return (
    <Panel className="mt-5">
      <h3 className="text-xl">Your Valorant match stats</h3>
      <p className="mt-1.5 mb-3 text-sm text-muted-foreground">
        From your last 20 matches (Tracker.gg or the in-game career page). The coach uses these with your test.
      </p>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(9.5em,1fr))] gap-3">
        <div className="grid gap-1">
          <Label htmlFor="stat-rank">Valorant rank</Label>
          <Select items={items} value={stats.rank} onValueChange={(rank) => onChange({ ...stats, rank: rank as string | null })}>
            <SelectTrigger id="stat-rank" className="h-11 w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              {items.map((it) => <SelectItem key={it.label} value={it.value}>{it.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        {FIELDS.map((f) => (
          <StatField
            key={f.key} id={`stat-${f.key}`} label={f.label} min={f.min} max={f.max} step={f.step} value={stats[f.key]}
            onCommit={(v) => v !== stats[f.key] && onChange({ ...stats, [f.key]: v })}
          />
        ))}
      </div>
      <p className="mt-2.5 text-sm text-muted-foreground">
        {edpi > 0
          ? `eDPI ${Math.round(edpi)} (DPI × sens). Most pros play around 200 to 400.`
          : 'Enter DPI and sensitivity to see your eDPI.'}
      </p>
    </Panel>
  );
}
