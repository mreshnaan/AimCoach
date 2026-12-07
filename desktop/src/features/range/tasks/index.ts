// The task list. Names are this app's own; the four coach tasks feed the coach's skills.
import { Assessment } from '@/features/range/tasks/assessment';
import { BotStrafeTask } from '@/features/range/tasks/botStrafe';
import { ClearTask, type ClearConfig } from '@/features/range/tasks/clear';
import { ClickTask, type ClickConfig } from '@/features/range/tasks/click';
import type { ShootBack } from '@/features/range/tasks/combat';
import { PeekTask } from '@/features/range/tasks/peek';
import { SprayTask } from '@/features/range/tasks/spray';
import { SwingTask, type SwingConfig } from '@/features/range/tasks/swing';
import { SwitchTrackTask } from '@/features/range/tasks/switchTrack';
import type { Task, TaskDef } from '@/features/range/tasks/task';
import { TrackTask, type TrackConfig } from '@/features/range/tasks/track';
import type { DrillId } from '@/lib/types';

const CENTER: ClickConfig = { seconds: 30, balls: 1, radius: 0.32, dist: 10, yaw: 28, pitch: 12, next: 'center', gap: 8, coach: 'flick' };
const MICRO: ClickConfig = { seconds: 30, balls: 1, radius: 0.1, dist: 12, yaw: 14, pitch: 7, next: 'hop', gap: 1.5, coach: 'precision' };
const STRAFE: TrackConfig = { seconds: 30, radius: 0.4, dist: 10, speed: [18, 42], turn: [0.35, 1.3], yaw: 24, bob: 0, coach: true };

/** Bots that shoot back: they need this long in the open, then hit this hard. */
const SHOOTS: ShootBack = { after: 0.6, every: 0.32, damage: 30 };
const TRADES: SwingConfig = { seconds: 60, spots: 5, dist: [9, 16], moves: ['swing', 'peek'], speed: 4.5, hold: [0.8, 1.6], afterKill: [0.15, 0.45], afterHide: [0.4, 0.9] };
const CLEAR: ClearConfig = { seconds: 90, spots: 12, bots: 6, dist: [8, 18], crouch: 0.25 };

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
  { id: 'reflex', name: 'Reflex Flick', category: 'flick', gun: null, blurb: 'One ball at a time, anywhere, and it only lasts a moment. React and flick before it goes.',
    make: () => new ClickTask({ seconds: 60, balls: 1, radius: 0.34, dist: 10, yaw: 30, pitch: 12, next: 'random', gap: 8, life: 0.85 }) },
  { id: 'wide', name: 'Wide Flick', category: 'flick', gun: null, blurb: 'Big flicks out to the sides and back to the centre. Smooth, fast, confident arm movement.',
    make: () => new ClickTask({ seconds: 60, balls: 1, radius: 0.34, dist: 10, yaw: 45, pitch: 14, next: 'center', gap: 15 }) },
  { id: 'shrink', name: 'Shrinking Balls', category: 'precision', gun: null, blurb: 'Three balls that shrink until they vanish. Hit them while they are still big.',
    make: () => new ClickTask({ seconds: 60, balls: 3, radius: 0.42, dist: 10, yaw: 16, pitch: 8, next: 'random', gap: 4, life: 2.4, shrink: true }) },
  { id: 'pin', name: 'Pin Point', category: 'precision', gun: null, blurb: 'Tiny far balls a short hop apart. Slow down, land it, click.',
    make: () => new ClickTask({ seconds: 60, balls: 1, radius: 0.08, dist: 16, yaw: 10, pitch: 5, next: 'hop', gap: 1.2 }) },
  { id: 'air', name: 'Air Track', category: 'tracking', gun: null, blurb: 'A fast ball that changes direction often and moves up and down. Stay on it.',
    make: () => new TrackTask({ seconds: 45, radius: 0.35, dist: 10, speed: [20, 45], turn: [0.3, 0.9], yaw: 26, bob: 9, coach: false }) },
  { id: 'switch', name: 'Switch Track', category: 'tracking', gun: null, blurb: 'Three drifting balls. Stay on one until it pops, then switch to the next as fast as you can.',
    make: () => new SwitchTrackTask({ seconds: 60, balls: 3, radius: 0.38, dist: 10, speed: [10, 24], yaw: 22, pitch: 9, hold: 1.2 }) },
  { id: 'trades', name: 'Trade Swings', category: 'scenario', gun: 'vandal', blurb: 'Bots swing out from cover one after another: kill one and the next swings in. Hold the angles.',
    make: () => new SwingTask(TRADES) },
  { id: 'trades-live', name: 'Trade Swings: Live', category: 'scenario', gun: 'vandal', blurb: 'Trade Swings, but the bots shoot back. Win the fight before they react; dying costs points.',
    make: () => new SwingTask({ ...TRADES, shootBack: SHOOTS }) },
  { id: 'repeek', name: 'Re-Peeker', category: 'scenario', gun: 'vandal', blurb: 'One enemy who keeps coming back: wide swings, jiggles, crouch and jump peeks. Shoots back.',
    make: () => new SwingTask({ ...TRADES, spots: 3, moves: ['peek', 'jiggle', 'crouch', 'swing', 'jump'], hold: [0.6, 1.2], afterKill: [0.7, 1.8], afterHide: [0.5, 1.4], shootBack: { ...SHOOTS, after: 0.7 } }) },
  { id: 'once', name: 'Miss and Gone', category: 'scenario', gun: 'vandal', blurb: '20 bots, each shows once. Miss and it ducks back for good. Make the first shot count.',
    make: () => new SwingTask({ ...TRADES, seconds: 150, spots: 6, moves: ['peek', 'swing', 'crouch'], hold: [0.9, 1.6], afterKill: [0.5, 1.2], afterHide: [0.5, 1.2], once: 20 }) },
  { id: 'flash', name: 'Flash Hold', category: 'scenario', gun: 'vandal', blurb: 'Hold while flashes pop before the swings. Look past the white and hit them as they come. They shoot back.',
    make: () => new SwingTask({ ...TRADES, spots: 4, flash: 0.7, afterKill: [0.6, 1.4], afterHide: [0.6, 1.4], shootBack: { ...SHOOTS, after: 0.75 } }) },
  { id: 'long', name: 'Long Angle', category: 'scenario', gun: 'operator', blurb: 'Far angles, quick peeks. Hold steady with a sniper (or a rifle) and hit them in the short window.',
    make: () => new SwingTask({ ...TRADES, spots: 3, dist: [17, 19.5], moves: ['peek', 'swing'], speed: 5, hold: [0.3, 0.6], afterKill: [0.8, 1.6], afterHide: [0.6, 1.6], shootBack: { after: 0.55, every: 0.6, damage: 150 } }) },
  { id: 'clear', name: 'Clear the Angles', category: 'scenario', gun: 'vandal', blurb: '6 bots hold 6 of 12 spots, new spots every round. Pre-aim each corner and clear them one at a time.',
    make: () => new ClearTask(CLEAR) },
  { id: 'clear-live', name: 'Clear the Angles: Live', category: 'scenario', gun: 'vandal', blurb: 'Clear the Angles, but each bot fires once you look its way. Dying loses the round.',
    make: () => new ClearTask({ ...CLEAR, shootBack: SHOOTS }) },
  { id: 'spray', name: 'Spray Control', category: 'recoil', gun: 'vandal', blurb: 'Hold fire and keep the whole magazine on the ball by pulling down against the recoil. Try every rifle.',
    make: (g) => new SprayTask(g.magazine) },
];

/** Which task a coach drill opens. */
export const DRILL_TASK: Record<DrillId, string> = { flick: 'center', precision: 'micro', tracking: 'strafe', peek: 'peek' };
