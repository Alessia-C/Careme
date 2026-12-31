import { afterEach, describe, expect, it, vi } from 'vitest';
import useServiceStatusStore from '@/stores/serviceStatusStore';
import { ServiceUnavailableError, UnauthorizedError } from './apiFetch';
import { queryClient } from './queryClient';
import { setUnauthorizedHandler } from './unauthorized';

afterEach(() => {
  queryClient.clear();
  useServiceStatusStore.setState({ isUnavailable: false });
});

describe('queryClient', () => {
  it('reports a 401 from a query to the unauthorized handler, without retrying', async () => {
    const handler = vi.fn();
    const unregister = setUnauthorizedHandler(handler);
    const queryFn = vi.fn().mockRejectedValue(new UnauthorizedError());

    await expect(
      queryClient.fetchQuery({ queryKey: ['products'], queryFn }),
    ).rejects.toBeInstanceOf(UnauthorizedError);

    expect(handler).toHaveBeenCalledTimes(1);
    unregister();
  });

  it('reports a 401 from a mutation to the unauthorized handler', async () => {
    const handler = vi.fn();
    const unregister = setUnauthorizedHandler(handler);

    await queryClient
      .getMutationCache()
      .build(queryClient, {
        mutationFn: () => Promise.reject(new UnauthorizedError()),
      })
      .execute(undefined)
      .catch(() => {});

    expect(handler).toHaveBeenCalledTimes(1);
    unregister();
  });

  it('flags the service as unavailable when a query fails with a 503', async () => {
    const queryFn = vi.fn().mockRejectedValue(new ServiceUnavailableError());

    await queryClient
      .fetchQuery({ queryKey: ['products'], queryFn, retry: false })
      .catch(() => {});

    expect(useServiceStatusStore.getState().isUnavailable).toBe(true);
  });

  it('flags the service as unavailable when a mutation fails with a 503', async () => {
    await queryClient
      .getMutationCache()
      .build(queryClient, {
        mutationFn: () => Promise.reject(new ServiceUnavailableError()),
      })
      .execute(undefined)
      .catch(() => {});

    expect(useServiceStatusStore.getState().isUnavailable).toBe(true);
  });

  it('does not flag the service for any other error', async () => {
    await queryClient
      .fetchQuery({
        queryKey: ['products'],
        queryFn: () => Promise.reject(new Error('500')),
        retry: false,
      })
      .catch(() => {});

    expect(useServiceStatusStore.getState().isUnavailable).toBe(false);
  });

  // The flag is set by onError, which React Query calls only after the last
  // retry: a short 502 must not replace the whole app.
  it('retries a query that failed with a 503 like any other error', () => {
    const retry = queryClient.getDefaultOptions().queries?.retry;
    if (typeof retry !== 'function') {
      throw new Error('retry should be a function');
    }

    expect(retry(0, new ServiceUnavailableError())).toBe(true);
    expect(retry(3, new ServiceUnavailableError())).toBe(false);
  });

  // By default React Query holds a mutation back while offline and sends it
  // when the network returns: an action must fail at once instead.
  it('runs the mutations even when offline, so they fail at once', () => {
    expect(queryClient.getDefaultOptions().mutations?.networkMode).toBe(
      'always',
    );
  });

  it('keeps the default network mode of the queries', () => {
    expect(
      queryClient.getDefaultOptions().queries?.networkMode,
    ).toBeUndefined();
  });

  it('does not retry a query that failed with 401', () => {
    const retry = queryClient.getDefaultOptions().queries?.retry;
    if (typeof retry !== 'function') {
      throw new Error('retry should be a function');
    }

    expect(retry(0, new UnauthorizedError())).toBe(false);
    expect(retry(0, new Error('network'))).toBe(true);
    expect(retry(3, new Error('network'))).toBe(false);
  });
});
