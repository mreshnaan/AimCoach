// Riot Client stats (optional): the player's recent matches and the sync that fills them.
import { create } from 'zustand';

import { api, errorText } from '@/lib/api';
import type { RiotView } from '@/lib/types';

const LIST_LIMIT = 50;

interface RiotState {
  view: RiotView | null;
  syncing: boolean;
  message: string | null;
  load: () => Promise<void>;
  sync: () => Promise<void>;
}

export const useRiot = create<RiotState>()((set, get) => ({
  view: null,
  syncing: false,
  message: null,
  load: async () => {
    try {
      set({ view: await api.riotMatches(LIST_LIMIT) });
    } catch (e) {
      set({ message: errorText(e) });
    }
  },
  sync: async () => {
    set({ syncing: true, message: null });
    try {
      const r = await api.riotSync();
      const added = r.added ? `${r.added} new match${r.added === 1 ? '' : 'es'}` : 'no new matches';
      set({ message: `Synced ${r.player}: ${added}${r.rank ? `, rank ${r.rank}` : ''}. Your coach now uses these stats.` });
      await get().load();
    } catch (e) {
      set({ message: errorText(e) });
    } finally {
      set({ syncing: false });
    }
  },
}));
