import { act, renderHook } from '@testing-library/react';

import { useLocalStorage } from '@/hooks/useLocalStorage';

describe('useLocalStorage', () => {
  beforeEach(() => localStorage.clear());

  it('starts from the fallback and remembers changes', () => {
    const { result } = renderHook(() => useLocalStorage('tab', 'coach'));
    expect(result.current[0]).toBe('coach');
    act(() => result.current[1]('plan'));
    expect(result.current[0]).toBe('plan');
    expect(renderHook(() => useLocalStorage('tab', 'coach')).result.current[0]).toBe('plan');
  });

  it('ignores a broken saved value', () => {
    localStorage.setItem('tab', '{not json');
    expect(renderHook(() => useLocalStorage('tab', 'coach')).result.current[0]).toBe('coach');
  });
});
