// Which tab is open (remembered between launches) and a drill another screen asked Train to start.
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import type { DrillId } from '@/lib/types';

export const TAB_IDS = ['coach', 'ask', 'train', 'plan', 'progress', 'matches', 'clips', 'settings'] as const;
export type TabId = (typeof TAB_IDS)[number];
/** A coach drill, the full assessment, or any range task by id. */
export type DrillRequest = DrillId | 'full' | { task: string };

interface NavState {
  tab: TabId;
  drill: DrillRequest | null;
  go: (tab: TabId) => void;
  startDrill: (drill: DrillRequest) => void;
  takeDrill: () => DrillRequest | null;
}

export const useNav = create<NavState>()(
  persist(
    (set, get) => ({
      tab: 'coach',
      drill: null,
      go: (tab) => set({ tab }),
      startDrill: (drill) => set({ tab: 'train', drill }),
      takeDrill: () => {
        const drill = get().drill;
        set({ drill: null });
        return drill;
      },
    }),
    {
      name: 'aimcoach.nav',
      partialize: (s) => ({ tab: s.tab }),
      merge: (saved, current) => {
        const tab = (saved as Partial<NavState> | undefined)?.tab;
        return { ...current, tab: tab && TAB_IDS.includes(tab) ? tab : current.tab };
      },
    },
  ),
);
