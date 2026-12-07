// The Train screen: pick a task and a gun, play it in the 3D range, see and save the result.
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { loadPack, type Pack } from '@/features/range/engine/weapons';
import { BACKDROPS, type Backdrop } from '@/features/range/engine/scene';
import { ChoiceRow } from '@/features/range/ChoiceRow';
import { RangeView } from '@/features/range/RangeView';
import { RunResult } from '@/features/range/RunResult';
import { saveRun, type Saved } from '@/features/range/save';
import { TaskGrid } from '@/features/range/TaskGrid';
import { ASSESSMENT_ID, DRILL_TASK, TASKS } from '@/features/range/tasks/index';
import type { Result } from '@/features/range/tasks/task';
import { api, errorText } from '@/lib/api';
import { useNav } from '@/stores/useNav';

/** Used until the player enters their in-game sensitivity on the Coach screen. */
const DEFAULT_SENS = 0.4;
/** The backdrop is a small UI preference, kept in localStorage. */
const BACKDROP_KEY = 'aimcoach.range.backdrop';
const savedBackdrop = (): Backdrop => {
  const v = localStorage.getItem(BACKDROP_KEY);
  return BACKDROPS.some((b) => b.id === v) ? (v as Backdrop) : 'sky';
};

type Stage =
  | { kind: 'menu'; note?: string }
  | { kind: 'play'; run: number }
  | { kind: 'result'; result: Result; saved: Saved | null; error: string | null };

export function RangePage() {
  const [pack, setPack] = useState<Pack | null>(null);
  const [sens, setSens] = useState<number | null>(null);
  const [taskId, setTaskId] = useState(ASSESSMENT_ID);
  const [gunId, setGunId] = useState('vandal');
  const [backdrop, setBackdrop] = useState<Backdrop>(savedBackdrop);
  const pickBackdrop = (id: string) => {
    localStorage.setItem(BACKDROP_KEY, id);
    setBackdrop(id as Backdrop);
  };
  const [stage, setStage] = useState<Stage>({ kind: 'menu' });
  const takeDrill = useNav((s) => s.takeDrill);
  const go = useNav((s) => s.go);

  useEffect(() => {
    void loadPack().then(setPack);
    api.matchStats().then((m) => setSens(m.sens), () => setSens(null));
    // a drill asked for from the Coach or Plan screen
    const drill = takeDrill();
    if (drill) {
      setTaskId(drill === 'full' ? ASSESSMENT_ID : DRILL_TASK[drill]);
      setStage({ kind: 'play', run: Date.now() });
    }
  }, [takeDrill]);

  const def = TASKS.find((t) => t.id === taskId) ?? TASKS[0];
  const gun = pack?.guns.find((g) => g.id === gunId) ?? pack?.guns[0];
  /** Picking a task switches to its suggested gun; the player can still pick another. */
  const pickTask = (id: string) => {
    setTaskId(id);
    const suggested = TASKS.find((t) => t.id === id)?.gun;
    if (suggested) setGunId(suggested);
  };
  const play = (id = taskId) => {
    if (id !== taskId) pickTask(id);
    setStage({ kind: 'play', run: Date.now() });
  };

  const finish = (result: Result | null) => {
    if (!result) return setStage({ kind: 'menu', note: 'Run stopped. Nothing was saved.' });
    setStage({ kind: 'result', result, saved: null, error: null });
    saveRun(def, gun?.name ?? '', result).then(
      (saved) => setStage({ kind: 'result', result, saved, error: null }),
      (e) => setStage({ kind: 'result', result, saved: null, error: errorText(e) }),
    );
  };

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
          name={def.name} result={stage.result} saved={stage.saved} error={stage.error}
          onAgain={() => play()} onMenu={() => setStage({ kind: 'menu' })} onReport={() => go('coach')}
        />
      ) : (
        <>
          {stage.kind === 'menu' && stage.note && <p className="text-muted-foreground">{stage.note}</p>}
          <TaskGrid tasks={TASKS} selected={taskId} onSelect={pickTask} onPlay={play} />
          <div className="grid gap-2">
            <h3 className="text-lg">Gun {def.gun && <span className="text-sm text-muted-foreground">({pack?.guns.find((g) => g.id === def.gun)?.name ?? def.gun} suggested for this task)</span>}</h3>
            {pack && <ChoiceRow label="Gun" items={pack.guns} selected={gun?.id ?? ''} onSelect={setGunId} />}
            {pack && !pack.imported && (
              <p className="text-sm text-muted-foreground">
                No weapon pack imported: using a built-in rifle. Run <code>node tools/import-weapon-pack.mjs</code> to add the guns.
              </p>
            )}
          </div>
          <div className="grid gap-2">
            <h3 className="text-lg">Background</h3>
            <ChoiceRow label="Background" items={BACKDROPS} selected={backdrop} onSelect={pickBackdrop} />
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Button size="lg" disabled={!pack} onClick={() => play()}>Play {def.name}</Button>
            <span className="text-sm text-muted-foreground">
              Sensitivity {sens ?? DEFAULT_SENS}{sens === null && ' (set your in-game sensitivity on the Coach screen)'} · Esc stops a run
            </span>
          </div>
        </>
      )}
      {stage.kind === 'play' && pack && gun && (
        <RangeView key={stage.run} pack={pack} gun={gun} def={def} sens={sens ?? DEFAULT_SENS} backdrop={backdrop} onDone={finish} />
      )}
    </section>
  );
}
