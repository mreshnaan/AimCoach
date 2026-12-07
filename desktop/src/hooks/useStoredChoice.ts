// A small UI preference kept in localStorage, limited to known values.
import { useCallback, useState } from 'react';

export function useStoredChoice<T extends string>(key: string, allowed: readonly T[], fallback: T): [T, (value: string) => void] {
  const [value, setValue] = useState<T>(() => {
    const saved = localStorage.getItem(key);
    return allowed.includes(saved as T) ? (saved as T) : fallback;
  });
  const choose = useCallback((next: string) => {
    if (!allowed.includes(next as T)) return;
    localStorage.setItem(key, next);
    setValue(next as T);
  }, [key, allowed]);
  return [value, choose];
}
