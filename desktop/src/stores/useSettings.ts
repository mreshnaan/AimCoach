// Settings screen data. Every action resolves to a message for the form that called it.
import { create } from 'zustand';

import { api, errorText } from '@/lib/api';
import type { AppSettings, SettingsView } from '@/lib/types';

interface SettingsState {
  view: SettingsView | null;
  error: string | null;
  load: () => Promise<void>;
  save: (settings: AppSettings) => Promise<string>;
  setApiKey: (key: string) => Promise<string>;
  importBrowser: (json: string) => Promise<string>;
}

const attempt = async (run: () => Promise<string>) => {
  try {
    return await run();
  } catch (e) {
    return errorText(e);
  }
};

export const useSettings = create<SettingsState>()((set, get) => ({
  view: null,
  error: null,
  load: async () => {
    try {
      set({ view: await api.settings(), error: null });
    } catch (e) {
      set({ error: errorText(e) });
    }
  },
  save: (settings) => attempt(async () => {
    await api.setSettings(settings);
    await get().load();
    return 'Saved.';
  }),
  setApiKey: (key) => attempt(async () => {
    await api.setApiKey(key);
    await get().load();
    return key.trim() ? 'Key saved in Windows Credential Manager.' : 'Key removed.';
  }),
  importBrowser: (json) => attempt(async () => {
    const [tests, logs] = await api.importBrowserData(json);
    return `Imported ${tests} tests and ${logs} Aim Lab runs.`;
  }),
}));
