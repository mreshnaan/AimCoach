// The task list. Names are this app's own; the four coach tasks feed the coach's skills.
import { Assessment } from '@/features/range/tasks/assessment';
import { BotStrafeTask } from '@/features/range/tasks/botStrafe';
import { ClickTask, type ClickConfig } from '@/features/range/tasks/click';
import { PeekTask } from '@/features/range/tasks/peek';
import { SprayTask } from '@/features/range/tasks/spray';
import type { Task, TaskDef } from '@/features/range/tasks/task';
import { TrackTask, type TrackConfig } from '@/features/range/tasks/track';
import type { DrillId } from '@/lib/types';

const CENTER: ClickConfig = { seconds: 30, balls: 1, radius: 0.32, dist: 10, yaw: 28, pitch: 12, next: 'center', gap: 8, coach: 'flick' };
const MICRO: ClickConfig = { seconds: 30, balls: 1, radius: 0.1, dist: 12, yaw: 14, pitch: 7, next: 'hop', gap: 1.5, coach: 'precision' };
const STRAFE: TrackConfig = { seconds: 30, radius: 0.4, dist: 10, speed: [18, 42], turn: [0.35, 1.3], yaw: 24, bob: 0, coach: true };

const sized = <T extends { seconds: number }>(c: T, seconds: number): T => ({ ...c, seconds });

/** The coach's drills as range tasks (used by the plan's "start drill" and the assessment). */
export function coachTask(drill: DrillId, seconds = 30): Task {
  if (drill === 'flick') return new ClickTask(sized(CENTER, seconds));
  if (drill === 'precision') return new ClickTask(sized(MICRO, seconds));
  if (drill === 'tracking') return new TrackTask(sized(STRAFE, seconds));
  return new PeekTask(seconds >= 30 ? 12 : 8);
}

export const ASSESSMENT_ID = 'assessment';

export const TASKS: TaskDef[] = [
  { id: ASSESSMENT_ID, name: 'Assessment', category: 'flick', gun: 'vandal', blurb: 'Four short parts that measure your flick, precision, tracking, reaction and crosshair placement. Updates your aim score.',
    make: () => new Assessment([
      { name: 'Center flick', task: coachTask('flick', 20) }, { name: 'Micro flick', task: coachTask('precision', 20) },
      { name: 'Strafe track', task: coachTask('tracking', 20) }, { name: 'Peek', task: coachTask('peek', 20) },
    ]) },
  { id: 'grid', name: 'Grid Flick', category: 'flick', gun: null, blurb: 'Three balls at once. Shoot one, another appears. Fast, clean flicks.',
    make: () => new ClickTask({ seconds: 60, balls: 3, radius: 0.38, dist: 10, yaw: 12, pitch: 7, next: 'random', gap: 4.5 }) },
  { id: 'six', name: 'Six Balls', category: 'flick', gun: null, blurb: 'Six small balls spread wider. Pick the next one before you shoot.',
    make: () => new ClickTask({ seconds: 60, balls: 6, radius: 0.28, dist: 10, yaw: 18, pitch: 9, next: 'random', gap: 4 }) },
  { id: 'center', name: 'Center Flick', category: 'flick', gun: null, blurb: 'Flick out to a ball, then back to the centre. Measures your flick skill.',
    make: () => coachTask('flick') },
  { id: 'micro', name: 'Micro Flick', category: 'precision', gun: null, blurb: 'Tiny balls a short hop apart. Small, controlled corrections. Measures precision.',
    make: () => coachTask('precision') },
  { id: 'moving', name: 'Moving Flick', category: 'flick', gun: null, blurb: 'Three balls drifting around. Lead and click them.',
    make: () => new ClickTask({ seconds: 60, balls: 3, radius: 0.36, dist: 10, yaw: 16, pitch: 8, next: 'random', gap: 5, speed: [6, 16] }) },
  { id: 'strafe', name: 'Strafe Track', category: 'tracking', gun: null, blurb: 'A ball strafes left and right with sudden turns. Keep your crosshair on it. Measures tracking.',
    make: () => coachTask('tracking') },
  { id: 'smooth', name: 'Smooth Track', category: 'tracking', gun: null, blurb: 'A slower ball that also moves up and down. Smooth, steady mouse control.',
    make: () => new TrackTask({ seconds: 45, radius: 0.35, dist: 10, speed: [12, 26], turn: [0.8, 2], yaw: 20, bob: 4, coach: false }) },
  { id: 'peek', name: 'Peek', category: 'reaction', gun: 'sheriff', blurb: 'A dummy steps out from a pillar. Hold your crosshair at head height on an edge and click the head.',
    make: () => coachTask('peek') },
  { id: 'bots', name: 'Bot Strafe', category: 'reaction', gun: 'vandal', blurb: 'Three robot bots strafe between pillars and stop when they turn. Headshots kill; body shots take four.',
    make: () => new BotStrafeTask({ seconds: 60, bots: 3, speed: 4.2, turn: [0.35, 1.2], width: 5.5 }) },
  { id: 'spray', name: 'Spray Control', category: 'recoil', gun: 'vandal', blurb: 'Hold fire and keep the whole magazine on the ball by pulling down against the recoil. Try every rifle.',
    make: (g) => new SprayTask(g.magazine) },
];

/** Which task a coach drill opens. */
export const DRILL_TASK: Record<DrillId, string> = { flick: 'center', precision: 'micro', tracking: 'strafe', peek: 'peek' };
