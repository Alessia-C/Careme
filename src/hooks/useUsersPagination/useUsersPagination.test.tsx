import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useUsersPagination } from './useUsersPagination';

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

const renderPagination = () => {
  const client = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return renderHook(() => useUsersPagination(), { wrapper });
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('useUsersPagination', () => {
  it('starts on the first page with the default page size', async () => {
    const fetchMock = mockFetch(
      jsonResponse({ users: makeUsers(10), total: 25 }),
    );
    const { result } = renderPagination();

    await waitFor(() => expect(result.current.isPending).toBe(false));

    expect(result.current.page).toBe(0);
    expect(result.current.pageSize).toBe(10);
    expect(result.current.totalPages).toBe(3);
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/users?offset=0&limit=10',
      undefined,
    );
  });

  it('counts one page for an empty list', async () => {
    mockFetch(jsonResponse({ users: [], total: 0 }));
    const { result } = renderPagination();

    await waitFor(() => expect(result.current.isPending).toBe(false));

    expect(result.current.totalPages).toBe(1);
  });

  it('moves to the next and the previous page', async () => {
    mockFetch(
      jsonResponse({ users: makeUsers(10), total: 25 }),
      jsonResponse({ users: makeUsers(10, 10), total: 25 }),
    );
    const { result } = renderPagination();
    await waitFor(() => expect(result.current.isPending).toBe(false));

    act(() => result.current.goToNext());
    await waitFor(() => expect(result.current.isPlaceholderData).toBe(false));
    expect(result.current.page).toBe(1);

    act(() => result.current.goToPrevious());
    expect(result.current.page).toBe(0);
  });

  it('does not go before the first page', async () => {
    mockFetch(jsonResponse({ users: makeUsers(10), total: 25 }));
    const { result } = renderPagination();
    await waitFor(() => expect(result.current.isPending).toBe(false));

    act(() => result.current.goToPrevious());

    expect(result.current.page).toBe(0);
  });

  it('does not go past the last page', async () => {
    mockFetch(jsonResponse({ users: makeUsers(2), total: 2 }));
    const { result } = renderPagination();
    await waitFor(() => expect(result.current.isPending).toBe(false));

    act(() => result.current.goToNext());

    expect(result.current.page).toBe(0);
  });

  it('goes back to the first page when the page size changes', async () => {
    mockFetch(
      jsonResponse({ users: makeUsers(10), total: 25 }),
      jsonResponse({ users: makeUsers(10, 10), total: 25 }),
      jsonResponse({ users: makeUsers(5), total: 25 }),
    );
    const { result } = renderPagination();
    await waitFor(() => expect(result.current.isPending).toBe(false));
    act(() => result.current.goToNext());
    await waitFor(() => expect(result.current.isPlaceholderData).toBe(false));

    act(() => result.current.changePageSize(5));

    expect(result.current.page).toBe(0);
    expect(result.current.pageSize).toBe(5);
    await waitFor(() => expect(result.current.totalPages).toBe(5));
  });

  it('goes back to the last page when the current one is past it', async () => {
    mockFetch(
      jsonResponse({ users: makeUsers(2), total: 5 }),
      jsonResponse({ users: makeUsers(2, 2), total: 5 }),
      // Users deleted meanwhile: the third page is empty and the total fell.
      jsonResponse({ users: [], total: 4 }),
    );
    const { result } = renderPagination();
    await waitFor(() => expect(result.current.isPending).toBe(false));
    act(() => result.current.changePageSize(2));
    await waitFor(() => expect(result.current.totalPages).toBe(3));
    act(() => result.current.goToNext());
    await waitFor(() => expect(result.current.page).toBe(1));
    await waitFor(() => expect(result.current.isPlaceholderData).toBe(false));

    act(() => result.current.goToNext());

    await waitFor(() => expect(result.current.page).toBe(1));
    expect(result.current.totalPages).toBe(2);
  });

  it('does not reset the page when a page fails', async () => {
    mockFetch(
      jsonResponse({ users: makeUsers(10), total: 25 }),
      new Response(null, { status: 500 }),
      new Response(null, { status: 500 }),
    );
    const { result } = renderPagination();
    await waitFor(() => expect(result.current.isPending).toBe(false));

    act(() => result.current.goToNext());

    await waitFor(() => expect(result.current.isError).toBe(true), {
      timeout: 3000,
    });
    expect(result.current.page).toBe(1);
  });

  it('asks for the search and goes back to the first page when it changes', async () => {
    const fetchMock = mockFetch(
      jsonResponse({ users: makeUsers(10), total: 25 }),
      jsonResponse({ users: makeUsers(10, 10), total: 25 }),
      jsonResponse({ users: makeUsers(1), total: 1 }),
    );
    const { result } = renderPagination();
    await waitFor(() => expect(result.current.isPending).toBe(false));
    act(() => result.current.goToNext());
    await waitFor(() => expect(result.current.isPlaceholderData).toBe(false));

    act(() => result.current.changeSearch('anna@email.com'));

    expect(result.current.page).toBe(0);
    expect(result.current.search).toBe('anna@email.com');
    await waitFor(() => expect(result.current.total).toBe(1));
    expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/users?offset=0&limit=10&search=anna%40email.com',
      undefined,
    );
  });

  it('keeps the previous list on screen while a search loads', async () => {
    let answerSearch: (response: Response) => void = () => undefined;
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ users: makeUsers(10), total: 25 }))
      .mockImplementationOnce(
        () =>
          new Promise<Response>((resolve) => {
            answerSearch = resolve;
          }),
      );
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderPagination();
    await waitFor(() => expect(result.current.isPending).toBe(false));

    act(() => result.current.changeSearch('rossi'));

    await waitFor(() => expect(result.current.isPlaceholderData).toBe(true));
    expect(result.current.users).toHaveLength(10);
    expect(result.current.total).toBe(25);

    act(() => answerSearch(jsonResponse({ users: [], total: 0 })));
    await waitFor(() => expect(result.current.isPlaceholderData).toBe(false));
    expect(result.current.total).toBe(0);
  });

  it('does not send an empty search', async () => {
    const fetchMock = mockFetch(
      jsonResponse({ users: makeUsers(10), total: 25 }),
      jsonResponse({ users: makeUsers(1), total: 1 }),
    );
    const { result } = renderPagination();
    await waitFor(() => expect(result.current.isPending).toBe(false));
    act(() => result.current.changeSearch('anna'));
    await waitFor(() => expect(result.current.isPlaceholderData).toBe(false));

    act(() => result.current.changeSearch(''));

    expect(result.current.search).toBe('');
    // The list without a search is in the cache already.
    expect(result.current.total).toBe(25);
    expect(fetchMock.mock.calls[0]).toEqual([
      '/api/users?offset=0&limit=10',
      undefined,
    ]);
  });
});
