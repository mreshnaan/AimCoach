// Aim score per test over the rank bands. Hover or arrow keys move a crosshair with a readout.
import { useState, type KeyboardEvent, type PointerEvent } from 'react';

import { ChartTooltip } from '@/features/progress/ChartTooltip';
import { chartLayout, nearestIndex, showDateLabel, Y_TICKS } from '@/features/progress/chartScale';
import { RankBands } from '@/features/progress/RankBands';
import { useElementSize } from '@/hooks/useElementSize';
import type { Rank, TestRow } from '@/lib/types';

const LINE = 'var(--chart-line)';

export function ScoreChart({ tests, ranks }: { tests: TestRow[]; ranks: Rank[] }) {
  const [ref, { width, height }] = useElementSize<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const n = tests.length;
  const layout = chartLayout(width, height, n);
  const { x, y } = layout;
  const pts = tests.map((t, i) => [x(i), y(t.overall)] as const);

  const onPointer = (e: PointerEvent<SVGSVGElement>) =>
    n && setActive(nearestIndex(e.clientX - e.currentTarget.getBoundingClientRect().left, layout, n));
  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    if (!n || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    e.preventDefault();
    const from = active ?? n - 1;
    setActive(Math.max(0, Math.min(n - 1, from + (e.key === 'ArrowRight' ? 1 : -1))));
  };

  return (
    <div ref={ref} className="relative min-h-[300px]">
      {width > 0 && (
        <svg
          width={width} height={height} className="absolute inset-0 touch-none outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          role="img" aria-label="Aim score per test. Use the arrow keys to read each test." tabIndex={0}
          onPointerMove={onPointer} onPointerLeave={() => setActive(null)} onKeyDown={onKey} onBlur={() => setActive(null)}
        >
          <RankBands ranks={ranks} layout={layout} />
          {Y_TICKS.map((v) => (
            <text key={v} x={layout.left - 8} y={y(v) + 4} textAnchor="end" className="fill-muted-foreground text-[13px]">{v}</text>
          ))}
          {n === 0 && (
            <text x={width / 2} y={height / 2} textAnchor="middle" className="fill-muted-foreground text-[13px]">
              Take the full assessment to start your chart
            </text>
          )}
          {active !== null && (
            <line x1={pts[active][0]} x2={pts[active][0]} y1={layout.top} y2={layout.bottom} stroke="var(--mute)" strokeWidth={1} />
          )}
          {n > 1 && (
            <polyline points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke={LINE} strokeWidth={2}
              strokeLinejoin="round" strokeLinecap="round" />
          )}
          {pts.map(([px, py], i) => (
            <circle key={tests[i].d + i} cx={px} cy={py} r={i === active ? 7 : 5} fill={LINE} stroke="var(--panel)" strokeWidth={2} />
          ))}
          {tests.map((t, i) => showDateLabel(i, n) && (
            <text key={t.d + i} x={pts[i][0]} y={height - 8} textAnchor="middle" className="fill-muted-foreground text-[13px]">
              {t.d.slice(5)}
            </text>
          ))}
          {n > 0 && active === null && (
            <text x={pts[n - 1][0]} y={pts[n - 1][1] - 14} textAnchor={n > 1 ? 'end' : 'middle'}
              className="fill-foreground text-[15px] font-semibold [paint-order:stroke] [stroke-width:4px] [stroke:var(--panel)]">
              {tests[n - 1].overall}
            </text>
          )}
        </svg>
      )}
      {active !== null && pts[active] && (
        <ChartTooltip test={tests[active]} ranks={ranks} x={pts[active][0]} y={pts[active][1]} flip={pts[active][0] > width / 2} />
      )}
    </div>
  );
}
