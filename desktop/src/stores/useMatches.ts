// Matches screen data: recorded matches kept long-term and what the recorder is doing.
import { create } from 'zustand';

import { api, errorText } from '@/lib/api';
import type { MatchRow, MatchTotals, RecorderStatus } from '@/lib/types';

const LIST_LIMIT = 200;

interface MatchesState {
  matches: MatchRow[] | null;
  totals: MatchTotals | null;
  status: RecorderStatus | null;
  message: string | null;
  load: () => Promise<void>;
  onStatus: (s: RecorderStatus) => void;
  retry: (id: number) => Promise<void>;
  remove: (id: number) => Promise<void>;
}

export const useMatches = create<MatchesState>()((set, get) => ({
  matches: null,
  totals: null,
  status: null,
  message: null,
  load: async () => {
    try {
      const [matches, totals, status] = await Promise.all([api.matches(LIST_LIMIT), api.matchTotals(), api.recorderStatus()]);
      set({ matches, totals, status });
    } catch (e) {
      set({ message: errorText(e) });
    }
  },
  onStatus: (status) => {
    const before = get().status;
    set({ status });
    // a recording started or ended, or an analysis finished: the list changed
    if (before?.recording?.[0] !== status.recording?.[0] || before?.analysing !== status.analysing) get().load();
  },
  retry: async (id) => {
    try {
      await api.retryMatch(id);
      set({ message: 'Queued for analysis.' });
      await get().load();
    } catch (e) {
      set({ message: errorText(e) });
    }
  },
  remove: async (id) => {
    try {
      await api.deleteMatch(id);
      set({ message: 'Match deleted.' });
      await get().load();
    } catch (e) {
      set({ message: errorText(e) });
    }
  },
}));
