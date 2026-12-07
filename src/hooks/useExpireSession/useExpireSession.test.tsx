import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useExpireSession } from './useExpireSession';

const { logout, broadcastLogout } = vi.hoisted(() => ({
  logout: vi.fn(),
  broadcastLogout: vi.fn(),
}));

vi.mock('@/lib/auth/authApi', () => ({ logout }));
vi.mock('@/lib/auth/logoutChannel', () => ({ broadcastLogout }));

function renderExpireSession() {
  const queryClient = new QueryClient();
  function Wrapper({ children }: { children: ReactNode }) {
    const router = createMemoryRouter([{ path: '/', element: children }]);
    return (
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    );
  }
  return renderHook(() => useExpireSession(), { wrapper: Wrapper });
}

afterEach(() => {
  vi.clearAllMocks();
});

describe('useExpireSession', () => {
  it('logs out once when several requests fail with 401 together', async () => {
    logout.mockResolvedValue({ ok: true });
    const { result } = renderExpireSession();

    await act(async () => {
      await Promise.all([result.current(), result.current(), result.current()]);
    });

    expect(logout).toHaveBeenCalledTimes(1);
    expect(broadcastLogout).toHaveBeenCalledTimes(1);
    expect(broadcastLogout).toHaveBeenCalledWith('expired');
  });

  it('reports an unconfirmed logout when the server cannot be reached', async () => {
    logout.mockResolvedValue({ ok: false, reason: 'failed' });
    const { result } = renderExpireSession();

    await act(async () => {
      await result.current();
    });

    expect(broadcastLogout).toHaveBeenCalledWith('unconfirmed');
  });

  it('can expire again after the previous logout finished', async () => {
    logout.mockResolvedValue({ ok: true });
    const { result } = renderExpireSession();

    await act(async () => {
      await result.current();
    });
    await act(async () => {
      await result.current();
    });

    expect(logout).toHaveBeenCalledTimes(2);
  });
});
