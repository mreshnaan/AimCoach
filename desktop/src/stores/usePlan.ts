// Plan screen data: the shown day's session, its week and the 28-day streak.
import { create } from 'zustand';

import { api, errorText } from '@/lib/api';
import { today } from '@/lib/dates';
import type { PlanDay, Streak, WeekDay } from '@/lib/types';

interface PlanState {
  date: string;
  day: PlanDay | null;
  week: WeekDay[];
  streak: Streak | null;
  error: string | null;
  load: (date?: string) => Promise<void>;
  toggle: (blockId: string, done: boolean) => Promise<void>;
}

export const usePlan = create<PlanState>()((set, get) => ({
  date: today(),
  day: null,
  week: [],
  streak: null,
  error: null,
  load: async (date = get().date) => {
    set({ date });
    try {
      const [day, week, streak] = await Promise.all([api.planDay(date), api.planWeek(date), api.planStreak()]);
      set({ day, week, streak, error: null });
    } catch (e) {
      set({ error: errorText(e) });
    }
  },
  toggle: async (blockId, done) => {
    const day = get().day;
    if (day) {
      // tick at once; the reload below confirms it
      const ids = done ? [...new Set([...day.done, blockId])] : day.done.filter((x) => x !== blockId);
      set({ day: { ...day, done: ids } });
    }
    try {
      await api.setDone(get().date, blockId, done);
      await get().load();
    } catch (e) {
      set({ error: errorText(e) });
    }
  },
}));
