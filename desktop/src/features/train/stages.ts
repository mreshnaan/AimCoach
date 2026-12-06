// What the range overlay shows between drills.
import type { Mode } from '@/features/train/engine/phases';
import type { DrillId, RawDrills, SavedDrill, SavedTest } from '@/lib/types';

export type Result =
  | { kind: 'test'; saved: SavedTest }
  | { kind: 'drill'; drill: DrillId; raw: RawDrills; saved: SavedDrill };

export type Overlay =
  | { kind: 'ready' }
  | { kind: 'intro'; drill: DrillId; step: string }
  | { kind: 'saving' }
  | { kind: 'result'; result: Result }
  | { kind: 'stopped' }
  | { kind: 'error'; message: string; mode: Mode };
