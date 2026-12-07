// The Train screen's flow: menu -> playing -> result (saved to the coach), with the chosen task and gun.
import { useCallback, useEffect, useState } from 'react';

import { saveRun, type Saved } from '@/features/range/save';
import { ASSESSMENT_ID, DRILL_TASK, TASKS } from '@/features/range/tasks/index';
import type { Result } from '@/features/range/tasks/task';
import { errorText } from '@/lib/api';
import { useNav } from '@/stores/useNav';

export type Stage =
  | { kind: 'menu'; note?: string }
  | { kind: 'play'; run: number }
  | { kind: 'result'; result: Result; saved: Saved | null; error: string | null };

const taskDef = (id: string) => TASKS.find((t) => t.id === id) ?? TASKS[0];

export function useRunFlow() {
  const [taskId, setTaskId] = useState(ASSESSMENT_ID);
  const [gunId, setGunId] = useState('vandal');
  const [stage, setStage] = useState<Stage>({ kind: 'menu' });
  const takeDrill = useNav((s) => s.takeDrill);

  /** Picking a task switches to its suggested gun; the player can still pick another. */
  const pickTask = useCallback((id: string) => {
    setTaskId(id);
    const suggested = taskDef(id).gun;
    if (suggested) setGunId(suggested);
  }, []);

  const play = useCallback((id?: string) => {
    if (id) pickTask(id);
    setStage({ kind: 'play', run: Date.now() });
  }, [pickTask]);

  // a drill asked for from the Coach or Plan screen
  useEffect(() => {
    const drill = takeDrill();
    if (drill) play(typeof drill === 'object' ? drill.task : drill === 'full' ? ASSESSMENT_ID : DRILL_TASK[drill]);
  }, [takeDrill, play]);

  const def = taskDef(taskId);

  /** A run ended: null = stopped (nothing saved), else save it for the coach and show the result. */
  const finish = useCallback((result: Result | null, gunName: string) => {
    if (!result) return setStage({ kind: 'menu', note: 'Run stopped. Nothing was saved.' });
    setStage({ kind: 'result', result, saved: null, error: null });
    saveRun(def, gunName, result).then(
      (saved) => setStage({ kind: 'result', result, saved, error: null }),
      (e) => setStage({ kind: 'result', result, saved: null, error: errorText(e) }),
    );
  }, [def]);

  const menu = useCallback(() => setStage({ kind: 'menu' }), []);

  return { def, taskId, gunId, setGunId, stage, pickTask, play, finish, menu };
}
