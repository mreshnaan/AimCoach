import { drillOf, logName } from '@/features/range/save';
import { TASKS } from '@/features/range/tasks/index';

describe('saving runs', () => {
  it('maps coach tasks to their drill', () => {
    expect(['center', 'micro', 'strafe', 'peek', 'grid'].map(drillOf)).toEqual(['flick', 'precision', 'tracking', 'peek', null]);
  });

  it('names the score log entry, with the gun for spray control', () => {
    const def = (id: string) => TASKS.find((t) => t.id === id)!;
    expect(logName(def('grid'), 'Vandal')).toBe('Range: Grid Flick');
    expect(logName(def('spray'), 'Phantom')).toBe('Range: Spray Control (Phantom)');
  });
});
