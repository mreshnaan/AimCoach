// The Train screen: pick a task and a gun, play it in the 3D range, see and save the result.
import { BACKDROPS, type Backdrop } from '@/features/range/engine/scene';
import { DEFAULT_SENS, useSensitivity, useWeaponPack } from '@/features/range/hooks/useRangeSetup';
import { useRunFlow } from '@/features/range/hooks/useRunFlow';
import { RangeMenu } from '@/features/range/RangeMenu';
import { RangeView } from '@/features/range/RangeView';
import { RunResult } from '@/features/range/RunResult';
import { useStoredChoice } from '@/hooks/useStoredChoice';
import { useNav } from '@/stores/useNav';

const BACKDROP_IDS = BACKDROPS.map((b) => b.id);

export function RangePage() {
  const pack = useWeaponPack();
  const [sens, saveSens] = useSensitivity();
  const [backdrop, setBackdrop] = useStoredChoice<Backdrop>('aimcoach.range.backdrop', BACKDROP_IDS, 'light');
  const flow = useRunFlow();
  const go = useNav((s) => s.go);
  const gun = pack?.guns.find((g) => g.id === flow.gunId) ?? pack?.guns[0];
  const { stage } = flow;

  return (
    <section className="grid gap-5">
      <div>
        <h2 className="text-[clamp(26px,3.4vw,38px)]">Aim range</h2>
        <p className="mt-1.5 text-muted-foreground">
          3D tasks with real guns and recoil. The assessment and the four coach tasks (Center Flick, Micro Flick, Strafe
          Track, Peek) update your coach; the rest are training and keep a best score.
        </p>
      </div>
      {stage.kind === 'result' ? (
        <RunResult
          name={flow.def.name} result={stage.result} saved={stage.saved} error={stage.error}
          onAgain={() => flow.play()} onMenu={flow.menu} onReport={() => go('coach')}
        />
      ) : (
        <RangeMenu
          pack={pack} def={flow.def} gun={gun} backdrop={backdrop} sens={sens} note={stage.kind === 'menu' ? stage.note : undefined}
          onTask={flow.pickTask} onGun={flow.setGunId} onBackdrop={setBackdrop} onPlay={flow.play}
        />
      )}
      {stage.kind === 'play' && pack && gun && (
        <RangeView
          key={stage.run} pack={pack} gun={gun} def={flow.def} sens={sens ?? DEFAULT_SENS} onSens={saveSens} backdrop={backdrop}
          onDone={(result) => flow.finish(result, gun.name)}
        />
      )}
    </section>
  );
}
