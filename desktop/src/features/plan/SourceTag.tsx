// Coloured tag for where a block is played: Aim Coach (red), Aim Lab (teal), Valorant (grey).
import type { BlockSource } from '@/lib/types';
import { cn } from '@/lib/utils';

const SOURCE: Record<BlockSource, { label: string; className: string }> = {
  ac: { label: 'Aim Coach', className: 'bg-red' },
  al: { label: 'Aim Lab', className: 'bg-teal' },
  va: { label: 'Valorant', className: 'bg-muted-foreground' },
};

export function SourceTag({ src }: { src: BlockSource }) {
  const s = SOURCE[src];
  return <span className={cn('whitespace-nowrap rounded px-2 py-0.5 text-xs font-semibold text-white', s.className)}>{s.label}</span>;
}
