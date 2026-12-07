import { ClearTask, pickSome } from '@/features/range/tasks/clear';
import { ClickTask } from '@/features/range/tasks/click';
import { HIDE, plan, poseAt, retreat } from '@/features/range/tasks/moves';
import { SwingTask, type SwingConfig } from '@/features/range/tasks/swing';
import { SwitchTrackTask } from '@/features/range/tasks/switchTrack';
import { miss, run, shotAt, testContext } from '@/features/range/tasks/testing';

const fixed = () => 0.5;

describe('bot moves', () => {
  it('a peek comes out fast, holds, and goes back', () => {
    const p = plan('peek', { speed: 4, hold: 1 }, fixed);
    expect(poseAt(p, 0).open).toBe(false);
    expect(poseAt(p, 0.2).open).toBe(true);
    expect(poseAt(p, 0.2).off).toBeCloseTo(HIDE + 0.9);
    expect(poseAt(p, 1.0).open).toBe(true);
    expect(poseAt(p, 1.3).done).toBe(true);
    expect(poseAt(p, 1.3).off).toBe(0);
  });

  it('a jump peek leaves the ground, a crouch peek is low', () => {
    const jump = plan('jump', { speed: 4, hold: 0.5 }, fixed);
    const air = [0.1, 0.2, 0.3, 0.4].map((t) => poseAt(jump, t).y);
    expect(Math.max(...air)).toBeGreaterThan(0.3);
    expect(poseAt(plan('crouch', { speed: 4, hold: 0.5 }, fixed), 0.3).crouch).toBeLessThan(1);
  });

  it('a jiggle shows briefly twice before the real peek', () => {
    const p = plan('jiggle', { speed: 4, hold: 0.8 }, fixed);
    const opens: boolean[] = [];
    for (let t = 0; t < 2.5; t += 0.02) opens.push(poseAt(p, t).open);
    const shows = opens.filter((o, i) => o && !opens[i - 1]).length;
    expect(shows).toBe(3);
  });

  it('a retreat goes straight back to cover', () => {
    const p = retreat(2, 0.66);
    expect(poseAt(p, 0).off).toBe(2);
    expect(poseAt(p, 1).off).toBe(0);
    expect(poseAt(p, 1).crouch).toBe(0.66);
  });
});

const BASE: SwingConfig = { seconds: 60, spots: 3, dist: [10, 12], moves: ['peek'], speed: 4, hold: [1, 1], afterKill: [0.2, 0.2], afterHide: [0.5, 0.5] };
const head = (ctx: ReturnType<typeof testContext>) => ctx.targets.list.find((t) => t.tag === 1)!;

describe('swing drills', () => {
  it('trades: a kill brings the next bot in from another spot', () => {
    const ctx = testContext();
    const task = new SwingTask(BASE);
    task.start(ctx);
    expect(ctx.cover.length).toBeGreaterThanOrEqual(3);
    run(task, ctx, 1.3);
    expect(task.appeared).toBe(1);
    task.shot(ctx, shotAt(ctx, head(ctx)));
    expect(task.score()).toBe(150);
    expect(ctx.targets.list).toHaveLength(0);
    run(task, ctx, 0.3);
    expect(task.appeared).toBe(2);
    task.dispose(ctx);
    expect(ctx.cover).toHaveLength(0);
  });

  it('miss and gone: a miss sends the bot back, and the drill ends after the last bot', () => {
    const ctx = testContext();
    const task = new SwingTask({ ...BASE, once: 2 });
    task.start(ctx);
    run(task, ctx, 1.3);
    task.shot(ctx, miss());
    run(task, ctx, 0.3);
    // the bot ducked back long before its hold was up
    expect(ctx.targets.list).toHaveLength(0);
    expect(run(task, ctx, 10)).toBe(false);
    expect(task.result().lines.find(([k]) => k === 'Bots killed')?.[1]).toBe('0 of 2');
    task.dispose(ctx);
  });

  it('bots that shoot back hurt you, and dying costs points', () => {
    const ctx = testContext();
    const task = new SwingTask({ ...BASE, hold: [5, 5], shootBack: { after: 0.2, every: 0.1, damage: 30 } });
    task.start(ctx);
    run(task, ctx, 1.25);
    expect(task.label()).toMatch(/HP (100|70)/);
    run(task, ctx, 1);
    expect(task.score()).toBe(-300);
    expect(task.result().lines.find(([k]) => k === 'Deaths')?.[1]).toBe('1');
    task.dispose(ctx);
  });
});

describe('clear the angles', () => {
  it('picks different spots', () => {
    const picked = pickSome([1, 2, 3, 4, 5], 3, testContext().rand);
    expect(new Set(picked).size).toBe(3);
  });

  it('a round ends when every bot is dead, then a new one starts', () => {
    const ctx = testContext();
    const task = new ClearTask({ seconds: 90, spots: 6, bots: 3, dist: [8, 14], crouch: 0 });
    task.start(ctx);
    run(task, ctx, 0.7);
    expect(task.left).toBe(3);
    for (let i = 0; i < 3; i++) task.shot(ctx, shotAt(ctx, head(ctx)));
    expect(task.rounds).toBe(1);
    run(task, ctx, 1);
    expect(task.left).toBe(3);
    task.dispose(ctx);
  });
});

describe('ball drills', () => {
  it('timed balls run out and are replaced; shrinking balls get smaller', () => {
    const ctx = testContext();
    const task = new ClickTask({ seconds: 60, balls: 1, radius: 0.4, dist: 10, yaw: 10, pitch: 5, next: 'random', gap: 3, life: 1, shrink: true });
    task.start(ctx);
    const first = ctx.targets.list[0];
    run(task, ctx, 0.5);
    expect(first.radius).toBeLessThan(0.4);
    run(task, ctx, 0.6);
    expect(task.expired).toBe(1);
    expect(ctx.targets.list[0]).not.toBe(first);
  });

  it('switch track: staying on a ball pops it', () => {
    const ctx = testContext();
    const task = new SwitchTrackTask({ seconds: 60, balls: 2, radius: 0.4, dist: 10, speed: [5, 10], yaw: 20, pitch: 8, hold: 0.5 });
    task.start(ctx);
    const ball = ctx.targets.list[0];
    run(task, ctx, 0.6, () => ctx.aim.copy(ball.mesh.position).sub(ctx.eye).normalize());
    expect(task.pops).toBe(1);
    expect(ctx.targets.list).toHaveLength(2);
  });
});
