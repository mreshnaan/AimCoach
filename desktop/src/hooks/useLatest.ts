// A ref that always holds the latest value: lets long-lived listeners call the newest callback without re-binding.
import { useRef } from 'react';

export function useLatest<T>(value: T): { readonly current: T } {
  const ref = useRef(value);
  ref.current = value;
  return ref;
}
