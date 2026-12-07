import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
  QueryObserver,
} from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { queryClient } from '@/lib/api/queryClient';
import { broadcastLogout } from '@/lib/auth/logoutChannel';
import { ACCOUNT_DELETED_STATE } from '@/lib/auth/signedOut';
import useAuthStore from '@/stores/authStore';
import { useDeleteAccount } from './useDeleteAccount';

vi.mock('@/lib/auth/logoutChannel', () => ({ broadcastLogout: vi.fn() }));

const renderDelete = () => {
  // A client of its own, with the defaults of the app (network mode included).
  const client = new QueryClient({
    defaultOptions: queryClient.getDefaultOptions(),
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <MemoryRouter>{children}</MemoryRouter>
    </QueryClientProvider>
  );
  const view = renderHook(
    () => ({ ...useDeleteAccount(), location: useLocation() }),
    { wrapper },
  );
  return { ...view, client };
};

const noContent = () => new Response(null, { status: 204 });

// A fetch that waits to be answered by the test.
const holdFetch = () => {
  let answer: (response: Response) => void = () => {};
  const fetchMock = vi.fn(
    () => new Promise<Response>((resolve) => (answer = resolve)),
  );
  vi.stubGlobal('fetch', fetchMock);
  return { fetchMock, answer: (response: Response) => answer(response) };
};

beforeEach(() => {
  useAuthStore
    .getState()
    .setSession(
      { id: '1', email: 'jane@example.com', firstName: 'J', lastName: 'D' },
      'user',
      1790000000,
    );
});

afterEach(() => {
  onlineManager.setOnline(true);
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('useDeleteAccount', () => {
  it('drops the session and the cache, and goes to the login', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(noContent()));
    const { result, client } = renderDelete();
    client.setQueryData(['products'], ['Serum']);

    act(() => result.current.remove());

    await waitFor(() =>
      expect(result.current.location.pathname).toBe('/login'),
    );
    expect(result.current.location.state).toEqual(ACCOUNT_DELETED_STATE);
    expect(useAuthStore.getState().user).toBeNull();
    expect(client.getQueryData(['products'])).toBeUndefined();
    expect(broadcastLogout).toHaveBeenCalledExactlyOnceWith('account-deleted');
  });

  // A renewal restarted with the old expiry would find no session, and the
  // login page would say it expired.
  it('ends the session before the renewal is resumed', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(noContent()));
    const expiryWhenResumed: Array<number | null> = [];
    const unsubscribe = useAuthStore.subscribe((state, previous) => {
      if (previous.isRefreshPaused && !state.isRefreshPaused) {
        expiryWhenResumed.push(state.expiresAt);
      }
    });
    const { result } = renderDelete();

    act(() => result.current.remove());

    await waitFor(() => expect(expiryWhenResumed).toEqual([null]));
    unsubscribe();
  });

  it('pauses the renewal while the request runs and resumes it after a failure', async () => {
    const { fetchMock, answer } = holdFetch();
    const { result } = renderDelete();

    act(() => result.current.remove());
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(useAuthStore.getState().isRefreshPaused).toBe(true);
    expect(result.current.isDeleting).toBe(true);

    await act(async () => answer(new Response(null, { status: 500 })));

    await waitFor(() => expect(result.current.errorReason).toBe('failed'));
    expect(useAuthStore.getState().isRefreshPaused).toBe(false);
    expect(useAuthStore.getState().user).not.toBeNull();
    expect(result.current.location.pathname).toBe('/');
    expect(broadcastLogout).not.toHaveBeenCalled();
  });

  it('resumes the renewal when the request throws', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(null, { status: 401 })),
    );
    const { result } = renderDelete();

    act(() => result.current.remove());

    await waitFor(() => expect(result.current.isDeleting).toBe(false));
    expect(useAuthStore.getState().isRefreshPaused).toBe(false);
  });

  // Their answer would be a 401 once the account is gone, which says that the
  // session expired. After a failure they must not stay loading.
  it('cancels the queries still running and asks them again after a failure', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(null, { status: 500 })),
    );
    const { result, client } = renderDelete();
    const loading = vi.fn(() => new Promise<string>(() => {}));
    // An observer, as a mounted component would be: only watched queries are
    // asked again.
    const stop = new QueryObserver(client, {
      queryKey: ['loading'],
      queryFn: loading,
    }).subscribe(() => {});

    act(() => result.current.remove());

    await waitFor(() => expect(loading).toHaveBeenCalledTimes(2));
    stop();
  });

  it('ignores a second delete while one is running', async () => {
    const { fetchMock, answer } = holdFetch();
    const { result } = renderDelete();

    act(() => result.current.remove());
    await waitFor(() => expect(result.current.isDeleting).toBe(true));
    act(() => result.current.remove());

    expect(fetchMock).toHaveBeenCalledTimes(1);
    await act(async () => answer(noContent()));
  });

  // A deletion held back until the network returns would run long after the
  // click, with nothing the user can do to stop it.
  it('fails at once when offline instead of waiting for the network', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('offline'));
    vi.stubGlobal('fetch', fetchMock);
    onlineManager.setOnline(false);
    const { result } = renderDelete();

    act(() => result.current.remove());

    await waitFor(() => expect(result.current.errorReason).toBe('failed'));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('clears the failure on reset', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(null, { status: 429 })),
    );
    const { result } = renderDelete();

    act(() => result.current.remove());
    await waitFor(() =>
      expect(result.current.errorReason).toBe('rate-limited'),
    );
    act(() => result.current.reset());

    await waitFor(() => expect(result.current.errorReason).toBeNull());
  });
});
