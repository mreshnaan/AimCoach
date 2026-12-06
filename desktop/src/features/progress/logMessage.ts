// What the log form says after a run is saved, and why a run can't be saved.
import { thousands } from '@/lib/format';

/** Null when the run can be saved, else what to fix. */
export function checkRun(task: string, score: string): string | null {
  if (!task) return 'Pick a task first.';
  const n = Number(score);
  if (!score.trim() || !Number.isFinite(n) || n <= 0) return 'Enter a score above 0.';
  return null;
}

export function savedMessage(task: string, score: number, bestBefore: number): string {
  if (bestBefore && score > bestBefore) return `New best on ${task}, up ${thousands(score - bestBefore)}.`;
  return `Saved.${bestBefore ? ` Best is ${thousands(bestBefore)}.` : ''}`;
}
