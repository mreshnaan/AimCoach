// Clips screen data: analysed clips, and the progress of a running analysis.
import { create } from 'zustand';

import { api, errorText } from '@/lib/api';
import type { AnalysisProgress, ClipSummary, ClipTotals } from '@/lib/types';

/** Only the newest clips go to the UI; totals come from SQLite. */
const LIST_LIMIT = 100;

interface ClipsState {
  clips: ClipSummary[] | null;
  totals: ClipTotals | null;
  progress: AnalysisProgress | null;
  running: boolean;
  message: string | null;
  load: () => Promise<void>;
  analyse: () => Promise<void>;
  importExisting: () => Promise<void>;
  onProgress: (p: AnalysisProgress) => void;
}

export const useClips = create<ClipsState>()((set, get) => ({
  clips: null,
  totals: null,
  progress: null,
  running: false,
  message: null,
  load: async () => {
    try {
      const [clips, totals] = await Promise.all([api.clips(LIST_LIMIT), api.clipTotals()]);
      set({ clips, totals });
    } catch (e) {
      set({ message: errorText(e) });
    }
  },
  analyse: async () => {
    try {
      const total = await api.analyseClips();
      set(total ? { running: true, progress: null, message: null } : { message: 'No new clips to analyse.' });
    } catch (e) {
      set({ message: errorText(e) });
    }
  },
  importExisting: async () => {
    try {
      const n = await api.importAnalysisDir();
      set({ message: n ? `Imported ${n} analysed clips.` : 'No saved results found.' });
      await get().load();
    } catch (e) {
      set({ message: errorText(e) });
    }
  },
  onProgress: (p) => {
    set({ progress: p, running: !p.finished });
    // refresh the list every few clips and at the end, not on every event
    if (p.finished || p.done % 5 === 0) get().load();
    if (p.finished) set({ message: `Analysed ${p.done} clip${p.done === 1 ? '' : 's'}.` });
  },
}));
