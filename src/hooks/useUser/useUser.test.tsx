import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useUser } from './useUser';

const user = {
  id: 'u1',
  first_name: 'Chiara',
  last_name: 'Rossi',
  email: 'chiara.rossi@email.com',
  role: 'user',
  status: 'active',
};

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

const mockFetch = (...responses: Response[]) => {
  const fetchMock = vi.fn();
  for (const response of responses) {
    fetchMock.mockImplementationOnce(() => Promise.resolve(response));
  }
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

const renderUser = (id: string | null) => {
  // No wait between the attempts, so a retry does not slow the test down.
  const client = new QueryClient({
    defaultOptions: { queries: { retryDelay: 0 } },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return renderHook(() => useUser(id), { wrapper });
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('useUser', () => {
  it('loads the user', async () => {
    const fetchMock = mockFetch(jsonResponse({ user }));
    const { result } = renderUser('u1');

    expect(result.current.isPending).toBe(true);
    await waitFor(() => expect(result.current.isPending).toBe(false));

    expect(fetchMock).toHaveBeenCalledWith('/api/users/u1', undefined);
    expect(result.current.user).toEqual(user);
    expect(result.current.isError).toBe(false);
  });

  it('asks for nothing without an id', () => {
    const fetchMock = mockFetch();
    const { result } = renderUser(null);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.current.user).toBeUndefined();
  });

  it('does not retry a user that is not found', async () => {
    const fetchMock = mockFetch(new Response(null, { status: 404 }));
    const { result } = renderUser('u1');

    await waitFor(() => expect(result.current.isError).toBe(true));

    expect(result.current.isNotFound).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('retries once after a server error', async () => {
    const fetchMock = mockFetch(
      new Response(null, { status: 500 }),
      jsonResponse({ user }),
    );
    const { result } = renderUser('u1');

    await waitFor(() => expect(result.current.user).toEqual(user));

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('is an error that is not "not found" after two server errors', async () => {
    mockFetch(
      new Response(null, { status: 500 }),
      new Response(null, { status: 500 }),
    );
    const { result } = renderUser('u1');

    await waitFor(() => expect(result.current.isError).toBe(true));

    expect(result.current.isNotFound).toBe(false);
  });
});
