// Progress screen data: tests with aim scores, drill runs and the Aim Lab log.
import { create } from 'zustand';

import { api, errorText } from '@/lib/api';
import type { Progress } from '@/lib/types';

interface ProgressState {
  data: Progress | null;
  error: string | null;
  load: () => Promise<void>;
  /** Saves a run and resolves to the task's best before it (0 = first run). */
  addLog: (task: string, score: number, date: string) => Promise<number>;
  deleteLog: (id: number) => Promise<void>;
}

export const useProgress = create<ProgressState>()((set, get) => ({
  data: null,
  error: null,
  load: async () => {
    try {
      set({ data: await api.progress(), error: null });
    } catch (e) {
      set({ error: errorText(e) });
    }
  },
  addLog: async (task, score, date) => {
    const before = await api.addLog(task, score, date);
    await get().load();
    return before;
  },
  deleteLog: async (id) => {
    try {
      await api.deleteLog(id);
      await get().load();
    } catch (e) {
      set({ error: errorText(e) });
    }
  },
}));
