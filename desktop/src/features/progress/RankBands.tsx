// Background bands for the aim ranks, with the rank names at the right edge.
import type { ChartLayout } from '@/features/progress/chartScale';
import { MAX_SCORE } from '@/features/progress/chartScale';
import type { Rank } from '@/lib/types';

const MIN_LABEL_HEIGHT = 13;

export function RankBands({ ranks, layout }: { ranks: Rank[]; layout: ChartLayout }) {
  const { left, right, y, roomy } = layout;
  return (
    <g aria-hidden="true">
      {ranks.map((r, i) => {
        const top = ranks[i + 1]?.min ?? MAX_SCORE;
        const h = y(r.min) - y(top);
        return (
          <g key={r.name}>
            <rect x={left} y={y(top)} width={right - left} height={h} fill={r.colour} opacity={i % 2 ? 0.08 : 0.14} />
            {roomy && h > MIN_LABEL_HEIGHT && (
              <text x={right + 8} y={(y(r.min) + y(top)) / 2 + 4} className="fill-muted-foreground text-[13px]">{r.name}</text>
            )}
          </g>
        );
      })}
    </g>
  );
}
