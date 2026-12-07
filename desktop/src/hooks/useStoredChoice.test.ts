import { act, renderHook } from '@testing-library/react';

import { useStoredChoice } from '@/hooks/useStoredChoice';

const OPTIONS = ['sky', 'light', 'dark'] as const;

describe('useStoredChoice', () => {
  beforeEach(() => localStorage.clear());

  it('starts from the fallback, remembers a choice and ignores unknown values', () => {
    const { result } = renderHook(() => useStoredChoice('k', OPTIONS, 'sky'));
    expect(result.current[0]).toBe('sky');
    act(() => result.current[1]('dark'));
    expect(result.current[0]).toBe('dark');
    act(() => result.current[1]('neon'));
    expect(result.current[0]).toBe('dark');
    expect(renderHook(() => useStoredChoice('k', OPTIONS, 'sky')).result.current[0]).toBe('dark');
  });

  it('drops a stored value that is no longer offered', () => {
    localStorage.setItem('k', 'old');
    expect(renderHook(() => useStoredChoice('k', OPTIONS, 'light')).result.current[0]).toBe('light');
  });
});
