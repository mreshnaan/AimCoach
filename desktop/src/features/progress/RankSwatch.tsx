// A rank name in the text colour, with a dot in the rank's colour.
import { rankOf } from '@/lib/ranks';
import type { Rank } from '@/lib/types';

export function RankSwatch({ score, ranks }: { score: number; ranks: Rank[] }) {
  const r = rankOf(score, ranks);
  return (
    <span className="inline-flex items-center gap-1.5 font-semibold">
      <i className="size-2.5 rounded-full" style={{ background: r.colour }} aria-hidden="true" />
      {r.name} {score}
    </span>
  );
}
