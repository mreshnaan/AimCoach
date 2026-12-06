// Coach screen data: the report and the Valorant match stats, loaded from Rust.
import { create } from 'zustand';

import { api, errorText } from '@/lib/api';
import type { CoachReport, MatchStats } from '@/lib/types';

interface CoachState {
  report: CoachReport | null;
  stats: MatchStats | null;
  error: string | null;
  load: () => Promise<void>;
  saveStats: (stats: MatchStats) => Promise<void>;
}

export const useCoach = create<CoachState>()((set, get) => ({
  report: null,
  stats: null,
  error: null,
  load: async () => {
    try {
      const [report, stats] = await Promise.all([api.coachReport(), api.matchStats()]);
      set({ report, stats, error: null });
    } catch (e) {
      set({ error: errorText(e) });
    }
  },
  saveStats: async (stats) => {
    set({ stats });
    try {
      await api.setMatchStats(stats);
      await get().load();
    } catch (e) {
      set({ error: errorText(e) });
    }
  },
}));
