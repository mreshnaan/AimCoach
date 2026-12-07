// The pause panel: the run so far, resume / restart / quit, and sensitivity (plus the ADS and scoped multipliers).
import type { ReactNode } from 'react';

import { Input } from '@/components/ui/input';
import type { ZoomSens } from '@/features/range/engine/look';
import type { Hud } from '@/features/range/engine/range';
import type { TaskDef } from '@/features/range/tasks/task';

interface Props {
  def: TaskDef;
  hud: Hud | null;
  sens: number;
  onSens: (sens: number) => void;
  zoomSens: ZoomSens;
  onZoomSens: (z: ZoomSens) => void;
  onResume: () => void;
  onRestart: () => void;
  onQuit: () => void;
}

const Stat = ({ value, label, accent }: { value: ReactNode; label: string; accent?: boolean }) => (
  <div className="grid gap-0.5 border-r px-4 first:pl-0 last:border-r-0">
    <span className={`font-heading text-3xl ${accent ? 'text-primary' : ''}`}>{value}</span>
    <span className="text-xs text-muted-foreground">{label}</span>
  </div>
);

function Action({ label, hint, danger, onClick }: { label: string; hint: string; danger?: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick}
      className={`flex items-center justify-between rounded-lg px-3 py-2.5 text-left text-xl font-heading transition-colors hover:bg-white/5 ${danger ? 'text-primary' : ''}`}>
      {label}
      <kbd className="rounded border px-2 py-0.5 font-sans text-xs text-muted-foreground">{hint}</kbd>
    </button>
  );
}

/** A zoom sensitivity multiplier, as in the game's settings (1 = same feel as from the hip). */
function ZoomField({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="flex items-center justify-between gap-4 px-3 text-base text-muted-foreground">
      {label}
      <Input type="number" min={0.01} max={5} step={0.01} defaultValue={value} className="w-28 text-right"
        onChange={(e) => {
          const v = Number(e.target.value);
          if (v > 0 && v <= 5) onChange(v);
        }} />
    </label>
  );
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function PauseMenu({ def, hud, sens, onSens, zoomSens, onZoomSens, onResume, onRestart, onQuit }: Props) {
  const rate = hud && hud.shots ? Math.round((hud.hits / hud.shots) * 100) : null;
  return (
    <div className="absolute inset-0 flex bg-black/45">
      <aside className="flex w-[min(520px,92vw)] flex-col gap-6 border-r bg-background/95 p-8 backdrop-blur">
        <div>
          <p className="border-l-2 border-primary pl-2 text-sm text-muted-foreground">Paused</p>
          <h2 className="mt-1 text-4xl">{def.name}</h2>
        </div>
        <div className="flex border-y py-3">
          <Stat value={hud?.score ?? 0} label="Score" accent />
          <Stat value={hud ? `${hud.hits}/${hud.shots}` : '0/0'} label="Hits" />
          <Stat value={rate === null ? '–' : `${rate}%`} label="Hit rate" />
          <Stat value={clock(hud?.left ?? 0)} label="Time left" />
        </div>
        <nav className="grid gap-1">
          <Action label="Resume" hint="Tab" onClick={onResume} />
          <Action label="Restart" hint="T" onClick={onRestart} />
        </nav>
        <label className="flex items-center justify-between gap-4 px-3 text-xl font-heading">
          Sensitivity
          <Input type="number" min={0.01} max={10} step={0.01} defaultValue={sens} className="w-28 text-right"
            onChange={(e) => {
              const v = Number(e.target.value);
              if (v > 0 && v <= 10) onSens(v);
            }} />
        </label>
        <ZoomField label="ADS sensitivity ×" value={zoomSens.ads} onChange={(ads) => onZoomSens({ ...zoomSens, ads })} />
        <ZoomField label="Scoped sensitivity ×" value={zoomSens.scoped} onChange={(scoped) => onZoomSens({ ...zoomSens, scoped })} />
        <div className="mt-auto border-t pt-3">
          <Action label="Quit run" hint="Q" danger onClick={onQuit} />
        </div>
      </aside>
      <div className="flex flex-1 items-end justify-end gap-5 p-8 text-sm text-white/80">
        <span><kbd className="rounded border px-1.5">Tab</kbd> Resume</span>
        <span><kbd className="rounded border px-1.5">Q</kbd> Quit</span>
      </div>
    </div>
  );
}
