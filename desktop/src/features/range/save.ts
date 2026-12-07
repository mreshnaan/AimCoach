// Saves a finished run: the assessment as an aim test, coach tasks as drill runs, other tasks to the score log.
import { ASSESSMENT_ID, DRILL_TASK } from '@/features/range/tasks/index';
import type { Result, TaskDef } from '@/features/range/tasks/task';
import { api } from '@/lib/api';
import type { DrillId, RawDrills, SavedDrill, SavedTest } from '@/lib/types';

export type Saved =
  | { kind: 'test'; saved: SavedTest }
  | { kind: 'drill'; drill: DrillId; raw: RawDrills; saved: SavedDrill }
  | { kind: 'log'; bestBefore: number };

/** The coach drill a task measures, if any. */
export function drillOf(taskId: string): DrillId | null {
  const hit = Object.entries(DRILL_TASK).find(([, id]) => id === taskId);
  return hit ? (hit[0] as DrillId) : null;
}

/** Score log name, e.g. "Range: Grid Flick (Vandal)". */
export const logName = (def: TaskDef, gun: string) => `Range: ${def.name}${def.category === 'recoil' ? ` (${gun})` : ''}`;

export async function saveRun(def: TaskDef, gun: string, r: Result): Promise<Saved> {
  if (def.id === ASSESSMENT_ID) return { kind: 'test', saved: await api.saveTest(r.raw) };
  const drill = drillOf(def.id);
  if (drill && r.raw[drill]) return { kind: 'drill', drill, raw: r.raw, saved: await api.saveDrill(drill, r.raw) };
  return { kind: 'log', bestBefore: await api.addLog(logName(def, gun), r.score) };
}
