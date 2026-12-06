// Number and label formatting, matching the Rust coach's messages.
import type { DrillId, Skill } from '@/lib/types';

export const pct = (x: number): string => `${Math.round(x * 100)}%`;
export const msec = (x: number): string => `${Math.round(x)} ms`;
export const thousands = (n: number): string => Math.round(n).toLocaleString('en-US');

export const SKILL_NAME: Record<Skill, string> = {
  flick: 'Flicking',
  precision: 'Precision',
  tracking: 'Tracking',
  reaction: 'Reaction',
  placement: 'Crosshair placement',
};

export const DRILL_NAME: Record<DrillId, string> = {
  flick: 'Flick drill',
  precision: 'Precision drill',
  tracking: 'Tracking drill',
  peek: 'Peek drill',
};

/** 12.5 -> "0:12", 75 -> "1:15". */
export const clock = (secs: number): string => {
  const s = Math.round(secs);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** Seconds of play -> "3 h 20 min" / "45 min". */
export const playTime = (secs: number): string => {
  const mins = Math.round(secs / 60);
  return mins >= 60 ? `${Math.floor(mins / 60)} h ${mins % 60} min` : `${mins} min`;
};
