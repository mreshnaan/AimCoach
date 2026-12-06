// Subscribe to an event emitted by the Rust side for the lifetime of the component.
import { listen } from '@tauri-apps/api/event';
import { useEffect, useRef } from 'react';

export function useTauriEvent<T>(name: string, handler: (payload: T) => void): void {
  const latest = useRef(handler);
  latest.current = handler;

  useEffect(() => {
    let stop: (() => void) | undefined;
    let cancelled = false;
    listen<T>(name, (e) => latest.current(e.payload)).then((unlisten) => {
      if (cancelled) unlisten();
      else stop = unlisten;
    });
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [name]);
}
