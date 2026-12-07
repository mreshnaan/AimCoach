// What the Train screen needs before a run: the weapon pack and the player's in-game sensitivity.
import { useCallback, useEffect, useState } from 'react';

import { loadPack, type Pack } from '@/features/range/engine/weapons';
import { api } from '@/lib/api';

/** Used until the player enters their in-game sensitivity on the Coach screen. */
export const DEFAULT_SENS = 0.4;

/** The weapon pack (loaded once per app session); null while loading. */
export function useWeaponPack(): Pack | null {
  const [pack, setPack] = useState<Pack | null>(null);
  useEffect(() => {
    let live = true;
    void loadPack().then((p) => live && setPack(p));
    return () => {
      live = false;
    };
  }, []);
  return pack;
}

/** The sensitivity saved with the player's match stats; null when not set. */
export function useSensitivity(): [number | null, (sens: number) => void] {
  const [sens, setSens] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    api.matchStats().then((m) => live && setSens(m.sens), () => undefined);
    return () => {
      live = false;
    };
  }, []);
  /** Uses a new sensitivity now and saves it with the match stats (the coach reads it from there too). */
  const save = useCallback((value: number) => {
    setSens(value);
    void api.matchStats().then((m) => api.setMatchStats({ ...m, sens: value })).catch(() => undefined);
  }, []);
  return [sens, save];
}
