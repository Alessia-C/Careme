import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FEEDBACK_AUTO_CLOSE_MS } from '../../lib/feedbackMessages';
import { useTimedFlag } from './useTimedFlag';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('useTimedFlag', () => {
  it('is off at the start', () => {
    const { result } = renderHook(() => useTimedFlag());
    expect(result.current[0]).toBe(false);
  });

  it('turns itself off after 8 seconds, not before', () => {
    const { result } = renderHook(() => useTimedFlag());
    act(() => result.current[1](true));

    act(() => vi.advanceTimersByTime(FEEDBACK_AUTO_CLOSE_MS - 1));
    expect(result.current[0]).toBe(true);

    act(() => vi.advanceTimersByTime(1));
    expect(result.current[0]).toBe(false);
  });

  it('uses 8 seconds by default', () => {
    expect(FEEDBACK_AUTO_CLOSE_MS).toBe(8000);
  });

  it('can be turned off by hand, and then waits for nothing', () => {
    const { result } = renderHook(() => useTimedFlag());
    act(() => result.current[1](true));

    act(() => result.current[1](false));

    expect(result.current[0]).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('does not turn off earlier because of the render in between', () => {
    const { result, rerender } = renderHook(() => useTimedFlag());
    act(() => result.current[1](true));
    act(() => vi.advanceTimersByTime(5000));

    rerender();
    act(() => vi.advanceTimersByTime(2999));

    expect(result.current[0]).toBe(true);
    act(() => vi.advanceTimersByTime(1));
    expect(result.current[0]).toBe(false);
  });

  it('accepts another delay', () => {
    const { result } = renderHook(() => useTimedFlag(1000));
    act(() => result.current[1](true));

    act(() => vi.advanceTimersByTime(1000));

    expect(result.current[0]).toBe(false);
  });

  it('stops waiting when the component goes away', () => {
    const { result, unmount } = renderHook(() => useTimedFlag());
    act(() => result.current[1](true));

    unmount();

    expect(vi.getTimerCount()).toBe(0);
  });
});
