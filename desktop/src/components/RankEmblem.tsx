// The aim rank badge: a hexagon in the rank's colour, a ring showing progress to the next rank,
// chevrons for the tier and the score in the middle.
import { rankIndex, rankProgress } from '@/lib/ranks';
import type { Rank } from '@/lib/types';

const CX = 75;
const CY = 83;
const RING = 66;

const hexagon = (r: number) =>
  Array.from({ length: 6 }, (_, k) => {
    const a = (Math.PI / 3) * k - Math.PI / 2;
    return `${CX + r * Math.cos(a)},${CY + r * Math.sin(a)}`;
  }).join(' ');

interface Props {
  score: number;
  ranks: Rank[];
  className?: string;
}

export function RankEmblem({ score, ranks, className }: Props) {
  const i = rankIndex(score, ranks);
  const { colour, name } = ranks[i];
  const circ = 2 * Math.PI * RING;
  const hex = hexagon(52);
  return (
    <svg viewBox="0 0 150 166" role="img" aria-label={`Aim rank ${name}, score ${score}`} className={className}>
      <defs>
        <linearGradient id="emblem-fill" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={colour} />
          <stop offset="1" stopColor={colour} stopOpacity=".62" />
        </linearGradient>
      </defs>
      <circle cx={CX} cy={CY} r={RING} fill="none" stroke="var(--line)" strokeWidth="7" />
      <circle
        cx={CX} cy={CY} r={RING} fill="none" stroke={colour} strokeWidth="7" strokeLinecap="round"
        strokeDasharray={`${circ * rankProgress(score, ranks)} ${circ}`} transform={`rotate(-90 ${CX} ${CY})`}
      />
      <polygon points={hex} fill="url(#emblem-fill)" />
      <polygon points={hex} fill="none" stroke="#fff" strokeOpacity=".35" strokeWidth="2" />
      {Array.from({ length: Math.min(i + 1, 5) }, (_, k) => (
        <path
          key={k} d={`M56 ${112 - k * 7} l19 -8 19 8`} fill="none" stroke="#fff" strokeWidth="3"
          strokeOpacity={0.5 + k * 0.1}
        />
      ))}
      <text x={CX} y={CY + 1} textAnchor="middle" className="fill-white font-heading text-[30px] font-bold">
        {score}
      </text>
    </svg>
  );
}
