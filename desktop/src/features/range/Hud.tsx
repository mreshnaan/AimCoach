// Crosshair, time, score, ammo and the scope ring over the 3D range.
import type { Hud as HudState } from '@/features/range/engine/range';

export function Hud({ hud }: { hud: HudState | null }) {
  return (
    <div className="pointer-events-none absolute inset-0 font-heading text-white">
      {hud?.scoped ? (
        <div className="absolute inset-0" style={{ background: 'radial-gradient(circle at center, transparent 0 38vh, #000 38.2vh)' }}>
          <div className="absolute top-1/2 left-0 h-px w-full bg-black" />
          <div className="absolute top-0 left-1/2 h-full w-px bg-black" />
        </div>
      ) : (
        <div className="absolute top-1/2 left-1/2 size-1 -translate-1/2 rounded-full bg-[#39ff7a] shadow-[0_0_0_1px_#000]" />
      )}
      {hud && (
        <>
          <div className="absolute top-4 left-1/2 flex -translate-x-1/2 gap-6 rounded-lg bg-black/45 px-5 py-2 text-xl">
            <span>{Math.ceil(hud.left)}s</span>
            <span>{hud.score}</span>
          </div>
          {hud.label && <div className="absolute top-16 left-1/2 -translate-x-1/2 rounded bg-black/45 px-3 py-1 text-sm">{hud.label}</div>}
          <div className="absolute right-8 bottom-6 rounded-lg bg-black/45 px-4 py-2 text-2xl">
            {hud.reloading ? 'Reloading…' : `${hud.ammo} / ${hud.magazine}`}
          </div>
        </>
      )}
    </div>
  );
}
