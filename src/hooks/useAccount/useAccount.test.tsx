import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useAccount } from './useAccount';

const body = {
  account: { first_name: 'Jane', last_name: 'Doe', email: 'jane@example.com' },
};

const jsonResponse = (payload: unknown, status = 200) =>
  new Response(JSON.stringify(payload), { status });

const mockFetch = (...responses: Response[]) => {
  const fetchMock = vi.fn();
  for (const response of responses) {
    fetchMock.mockImplementationOnce(() => Promise.resolve(response));
  }
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

const renderAccount = (isEnabled = true) => {
  // No wait between the attempts, so a retry does not slow the test down.
  const client = new QueryClient({
    defaultOptions: { queries: { retryDelay: 0 } },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return renderHook(() => useAccount(isEnabled), { wrapper });
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('useAccount', () => {
  it('loads the account', async () => {
    const fetchMock = mockFetch(jsonResponse(body));
    const { result } = renderAccount();

    expect(result.current.isPending).toBe(true);
    await waitFor(() => expect(result.current.isPending).toBe(false));

    expect(fetchMock).toHaveBeenCalledWith('/api/account', undefined);
    expect(result.current.account).toEqual({
      firstName: 'Jane',
      lastName: 'Doe',
      email: 'jane@example.com',
    });
    expect(result.current.isError).toBe(false);
  });

  it('tries once more after a failure, then reports the error', async () => {
    const fetchMock = mockFetch(
      new Response(null, { status: 500 }),
      new Response(null, { status: 500 }),
    );
    const { result } = renderAccount();

    await waitFor(() => expect(result.current.isError).toBe(true));

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.current.account).toBeUndefined();
  });

  it('recovers when the retry succeeds', async () => {
    mockFetch(new Response(null, { status: 500 }), jsonResponse(body));
    const { result } = renderAccount();

    await waitFor(() => expect(result.current.account).toBeDefined());
    expect(result.current.isError).toBe(false);
  });

  it('does not retry an ended session', async () => {
    const fetchMock = mockFetch(new Response(null, { status: 401 }));
    const { result } = renderAccount();

    await waitFor(() => expect(result.current.isError).toBe(true));

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('asks for nothing while it is disabled', () => {
    const fetchMock = mockFetch();
    const { result } = renderAccount(false);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.current.account).toBeUndefined();
  });
});
