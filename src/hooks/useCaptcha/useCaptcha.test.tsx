import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useCaptcha } from './useCaptcha';

describe('useCaptcha', () => {
  it('starts without a token and without a reset', () => {
    const { result } = renderHook(() => useCaptcha());

    expect(result.current.token).toBe('');
    expect(result.current.hasToken).toBe(false);
    expect(result.current.resetCount).toBe(0);
  });

  it('keeps the token that the widget sends', () => {
    const { result } = renderHook(() => useCaptcha());

    act(() => result.current.onToken('token-1'));

    expect(result.current.token).toBe('token-1');
    expect(result.current.hasToken).toBe(true);
  });

  it('forgets the token and asks the widget for a new one', () => {
    const { result } = renderHook(() => useCaptcha());
    act(() => result.current.onToken('token-1'));

    act(() => result.current.reset());

    expect(result.current.token).toBe('');
    expect(result.current.resetCount).toBe(1);
  });

  it('asks again on every reset', () => {
    const { result } = renderHook(() => useCaptcha());

    act(() => result.current.reset());
    act(() => result.current.reset());

    expect(result.current.resetCount).toBe(2);
  });
});
