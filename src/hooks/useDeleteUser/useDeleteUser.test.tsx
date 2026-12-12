import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { queryClient } from '@/lib/api/queryClient';
import { USERS_LIST_QUERY_KEY, userDetailKey } from '@/lib/users/usersApi';
import { useDeleteUser } from './useDeleteUser';

const mockFetch = (...responses: Response[]) => {
  const fetchMock = vi.fn();
  for (const response of responses) {
    fetchMock.mockImplementationOnce(() => Promise.resolve(response));
  }
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

const renderDelete = (onDeleted = vi.fn()) => {
  // A client of its own, with the defaults of the app (network mode included).
  const client = new QueryClient({
    defaultOptions: queryClient.getDefaultOptions(),
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const view = renderHook(() => useDeleteUser(onDeleted), { wrapper });
  return { ...view, client, onDeleted };
};

afterEach(() => {
  onlineManager.setOnline(true);
  vi.unstubAllGlobals();
});

describe('useDeleteUser', () => {
  it('deletes the user, drops its detail and refreshes the list', async () => {
    const fetchMock = mockFetch(new Response(null, { status: 204 }));
    const { result, client, onDeleted } = renderDelete();
    client.setQueryData(userDetailKey('u1'), { id: 'u1' });
    client.setQueryData([...USERS_LIST_QUERY_KEY, ''], { pages: [] });

    act(() => result.current.remove('u1'));

    await waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledWith('/api/users/u1', {
      method: 'DELETE',
    });
    expect(client.getQueryData(userDetailKey('u1'))).toBeUndefined();
    expect(
      client.getQueryState([...USERS_LIST_QUERY_KEY, ''])?.isInvalidated,
    ).toBe(true);
  });

  it('exposes the reason of a failure and does not report a deletion', async () => {
    mockFetch(new Response(null, { status: 500 }));
    const { result, onDeleted } = renderDelete();

    act(() => result.current.remove('u1'));

    await waitFor(() => expect(result.current.errorReason).toBe('failed'));
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it('fails at once when offline and does not send the request later', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('offline'));
    vi.stubGlobal('fetch', fetchMock);
    onlineManager.setOnline(false);
    const { result, onDeleted } = renderDelete();

    act(() => result.current.remove('u1'));

    await waitFor(() => expect(result.current.errorReason).toBe('failed'));
    act(() => onlineManager.setOnline(true));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it('exposes not-allowed when the API refuses the target', async () => {
    mockFetch(
      new Response(
        JSON.stringify({ message: 'Admin accounts cannot be deleted' }),
        { status: 403 },
      ),
    );
    const { result, onDeleted } = renderDelete();

    act(() => result.current.remove('u1'));

    await waitFor(() => expect(result.current.errorReason).toBe('not-allowed'));
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it('clears the failure on reset', async () => {
    mockFetch(new Response(null, { status: 429 }));
    const { result } = renderDelete();

    act(() => result.current.remove('u1'));
    await waitFor(() =>
      expect(result.current.errorReason).toBe('rate-limited'),
    );
    act(() => result.current.reset());

    await waitFor(() => expect(result.current.errorReason).toBeNull());
  });

  it('ignores a second delete while one is running', async () => {
    let finish: (response: Response) => void = () => {};
    const fetchMock = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          finish = resolve;
        }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const { result, onDeleted } = renderDelete();

    act(() => result.current.remove('u1'));
    await waitFor(() => expect(result.current.isDeleting).toBe(true));
    act(() => result.current.remove('u1'));
    finish(new Response(null, { status: 204 }));

    await waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
