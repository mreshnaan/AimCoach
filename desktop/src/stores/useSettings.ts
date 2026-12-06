// Settings screen data. Every action resolves to a message for the form that called it.
import { create } from 'zustand';

import { api, errorText } from '@/lib/api';
import type { AppSettings, SettingsView } from '@/lib/types';

/** The saved settings out of the view (without the extra fields Rust adds). */
export const settingsOf = ({ playerName, outplayedDir, ffmpeg, clipSource, recorder }: SettingsView): AppSettings =>
  ({ playerName, outplayedDir, ffmpeg, clipSource, recorder });

interface SettingsState {
  view: SettingsView | null;
  error: string | null;
  load: () => Promise<void>;
  /** Saves the given fields, keeping the rest as they are. */
  save: (patch: Partial<AppSettings>) => Promise<string>;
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
  save: (patch) => attempt(async () => {
    const view = get().view;
    if (!view) throw new Error('Settings are still loading.');
    await api.setSettings({ ...settingsOf(view), ...patch });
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
