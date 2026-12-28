import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useProductsCount } from './useProductsCount';

const mockFetch = (response: Response) => {
  const fetchMock = vi.fn(() => Promise.resolve(response));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

const renderCount = (enabled: boolean) => {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={new QueryClient()}>
      {children}
    </QueryClientProvider>
  );
  return renderHook(() => useProductsCount(enabled), { wrapper });
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('useProductsCount', () => {
  it('asks for one product and returns the total of all of them', async () => {
    const fetchMock = mockFetch(
      new Response(JSON.stringify({ products: [], total: 50 })),
    );
    const { result } = renderCount(true);

    await waitFor(() => expect(result.current).toBe(50));
    expect(fetchMock).toHaveBeenCalledWith('/api/products?offset=0&limit=1', {
      signal: expect.any(AbortSignal),
    });
  });

  it('does not ask while disabled', () => {
    const fetchMock = mockFetch(new Response('{}'));
    const { result } = renderCount(false);

    expect(result.current).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('stays unknown when the request fails', async () => {
    const fetchMock = mockFetch(new Response(null, { status: 500 }));
    const { result } = renderCount(true);

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(result.current).toBeNull();
  });
});
