import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useDetailMode } from './useDetailMode';

interface Item {
  id: string;
}

const item: Item = { id: 'a' };

interface Request {
  data?: Item;
  isError?: boolean;
  isNotFound?: boolean;
}

const renderMode = (initial: Request = {}) =>
  renderHook(
    (props: Request) =>
      useDetailMode({
        data: props.data,
        isError: props.isError ?? false,
        isNotFound: props.isNotFound ?? false,
      }),
    { initialProps: initial },
  );

describe('useDetailMode', () => {
  it('starts in view, not updated', () => {
    const { result } = renderMode({ data: item });

    expect(result.current.isEditing).toBe(false);
    expect(result.current.isUpdated).toBe(false);
    expect(result.current.loaded).toBe(item);
  });

  it('edits once the item is there', () => {
    const { result } = renderMode({ data: item });

    act(() => result.current.startEdit());

    expect(result.current.isEditing).toBe(true);
  });

  it('does not edit without the item, even if the edit was asked', () => {
    const { result, rerender } = renderMode({ data: item });
    act(() => result.current.startEdit());

    rerender({ data: undefined });

    expect(result.current.isEditing).toBe(false);
  });

  it('hides the cached item when a request fails and nothing is edited', () => {
    const { result } = renderMode({ data: item, isError: true });

    expect(result.current.loaded).toBeUndefined();
  });

  it('keeps the item while editing when a refetch fails', () => {
    const { result, rerender } = renderMode({ data: item });
    act(() => result.current.startEdit());

    rerender({ data: item, isError: true });

    expect(result.current.loaded).toBe(item);
    expect(result.current.isEditing).toBe(true);
  });

  it('ends the edit', () => {
    const { result } = renderMode({ data: item });
    act(() => result.current.startEdit());

    act(() => result.current.endEdit());

    expect(result.current.isEditing).toBe(false);
  });

  it('marks the item as updated and ends the edit when it is saved', () => {
    const { result } = renderMode({ data: item });
    act(() => result.current.startEdit());

    act(() => result.current.finishUpdate());

    expect(result.current.isUpdated).toBe(true);
    expect(result.current.isEditing).toBe(false);
  });

  it('forgets the update when a new edit starts', () => {
    const { result } = renderMode({ data: item });
    act(() => result.current.startEdit());
    act(() => result.current.finishUpdate());

    act(() => result.current.startEdit());

    expect(result.current.isUpdated).toBe(false);
  });

  describe('status', () => {
    it('is loading while there is no item and no failure', () => {
      const { result } = renderMode();

      expect(result.current.status).toBe('loading');
    });

    it('is ready once the item is there', () => {
      const { result } = renderMode({ data: item });

      expect(result.current.status).toBe('ready');
    });

    it('is error when the request fails and nothing is edited', () => {
      const { result } = renderMode({ data: item, isError: true });

      expect(result.current.status).toBe('error');
    });

    it('is not-found when the item is gone', () => {
      const { result } = renderMode({ isError: true, isNotFound: true });

      expect(result.current.status).toBe('not-found');
    });

    it('stays ready while editing even if a refetch fails', () => {
      const { result, rerender } = renderMode({ data: item });
      act(() => result.current.startEdit());

      rerender({ data: item, isError: true });

      expect(result.current.status).toBe('ready');
    });
  });
});
