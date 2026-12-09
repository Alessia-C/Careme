import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useUsers } from './useUsers';

const makeUsers = (count: number, start = 0) =>
  Array.from({ length: count }, (_, index) => ({
    id: `u${start + index}`,
    first_name: `Name${start + index}`,
    last_name: 'Rossi',
    email: `user${start + index}@email.com`,
    role: 'user',
    status: 'active',
  }));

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

const renderUsers = (page = 0, pageSize = 2) => {
  const client = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return renderHook((props) => useUsers(props.page, props.pageSize), {
    wrapper,
    initialProps: { page, pageSize },
  });
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('useUsers', () => {
  it('loads the first page with the page size as limit', async () => {
    const fetchMock = mockFetch(
      jsonResponse({ users: makeUsers(2), total: 7 }),
    );
    const { result } = renderUsers(0, 5);

    await waitFor(() => expect(result.current.isPending).toBe(false));

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/users?offset=0&limit=5',
      undefined,
    );
    expect(result.current.users).toHaveLength(2);
    expect(result.current.total).toBe(7);
  });

  it('asks for the offset of the page', async () => {
    const fetchMock = mockFetch(
      jsonResponse({ users: makeUsers(2, 6), total: 8 }),
    );
    const { result } = renderUsers(3, 2);

    await waitFor(() => expect(result.current.isPending).toBe(false));

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/users?offset=6&limit=2',
      undefined,
    );
  });

  it('keeps the previous page while the next one loads', async () => {
    mockFetch(
      jsonResponse({ users: makeUsers(2), total: 4 }),
      jsonResponse({ users: makeUsers(2, 2), total: 4 }),
    );
    const { result, rerender } = renderUsers(0, 2);
    await waitFor(() => expect(result.current.users[0]?.id).toBe('u0'));

    rerender({ page: 1, pageSize: 2 });

    expect(result.current.isPlaceholderData).toBe(true);
    expect(result.current.users[0]?.id).toBe('u0');
    await waitFor(() => expect(result.current.users[0]?.id).toBe('u2'));
    expect(result.current.isPlaceholderData).toBe(false);
  });

  it('shows a page already seen without asking the API again', async () => {
    const fetchMock = mockFetch(
      jsonResponse({ users: makeUsers(2), total: 4 }),
      jsonResponse({ users: makeUsers(2, 2), total: 4 }),
    );
    const { result, rerender } = renderUsers(0, 2);
    await waitFor(() => expect(result.current.users[0]?.id).toBe('u0'));
    rerender({ page: 1, pageSize: 2 });
    await waitFor(() => expect(result.current.users[0]?.id).toBe('u2'));

    rerender({ page: 0, pageSize: 2 });

    expect(result.current.users[0]?.id).toBe('u0');
    expect(result.current.isPlaceholderData).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('enters the error state when the request fails', async () => {
    mockFetch(
      new Response(null, { status: 500 }),
      new Response(null, { status: 500 }),
    );
    const { result } = renderUsers();

    await waitFor(() => expect(result.current.isError).toBe(true), {
      timeout: 3000,
    });

    expect(result.current.users).toEqual([]);
  });

  it('does not ask the API again on window focus or reconnect', async () => {
    const fetchMock = mockFetch(
      jsonResponse({ users: makeUsers(1), total: 1 }),
    );
    const { result } = renderUsers();
    await waitFor(() => expect(result.current.isPending).toBe(false));
    fetchMock.mockClear();

    act(() => {
      window.dispatchEvent(new Event('focus'));
      window.dispatchEvent(new Event('online'));
    });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('asks a page again when an empty page shows its total is out of date', async () => {
    const fetchMock = mockFetch(
      jsonResponse({ users: makeUsers(2), total: 5 }),
      // Users deleted meanwhile: the second page is empty and the total fell.
      jsonResponse({ users: [], total: 2 }),
      jsonResponse({ users: makeUsers(2), total: 2 }),
    );
    const { result, rerender } = renderUsers(0, 2);
    await waitFor(() => expect(result.current.total).toBe(5));

    rerender({ page: 1, pageSize: 2 });
    await waitFor(() => expect(result.current.total).toBe(2));
    rerender({ page: 0, pageSize: 2 });

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/users?offset=0&limit=2',
      undefined,
    );
  });
});
