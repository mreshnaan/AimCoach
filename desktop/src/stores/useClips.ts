// Clips screen data: analysed clips, and the progress of a running analysis.
import { open } from '@tauri-apps/plugin-dialog';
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
  /** Pick a folder of saved analyser results (e.g. a backup) and load them. */
  importExisting: () => Promise<void>;
  /** Pick video files and analyse them. */
  importVideos: () => Promise<void>;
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
  importVideos: async () => {
    try {
      const picked = await open({ multiple: true, title: 'Pick Valorant videos to analyse', filters: [{ name: 'Video', extensions: ['mp4', 'mkv', 'mov'] }] });
      const paths = picked === null ? [] : Array.isArray(picked) ? picked : [picked];
      if (paths.length === 0) return;
      const total = await api.importVideos(paths);
      set({ running: true, progress: null, message: `Analysing ${total} video${total === 1 ? '' : 's'}…` });
    } catch (e) {
      set({ message: errorText(e) });
    }
  },
  importExisting: async () => {
    try {
      const dir = await open({ directory: true, title: 'Pick a folder of saved results (.json)' });
      if (typeof dir !== 'string') return;
      const n = await api.importAnalysisDir(dir);
      set({ message: n ? `Imported ${n} analysed clips.` : 'No saved results found in that folder.' });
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
