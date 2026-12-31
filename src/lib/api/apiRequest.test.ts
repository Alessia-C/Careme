import { afterEach, describe, expect, it, vi } from 'vitest';
import { ServiceUnavailableError, UnauthorizedError } from './apiFetch';
import { request, toFailure } from './apiRequest';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('request', () => {
  it('passes path and init to fetch and returns the response', async () => {
    const response = new Response(null, { status: 204 });
    const fetchMock = vi.fn().mockResolvedValue(response);
    vi.stubGlobal('fetch', fetchMock);
    const init = { method: 'DELETE' };

    expect(await request('/api/account', init)).toBe(response);
    expect(fetchMock).toHaveBeenCalledWith('/api/account', init);
  });

  it('returns null on a network error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));

    expect(await request('/api/account')).toBeNull();
  });

  it('lets an AbortError propagate instead of reporting a failure', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new DOMException('Aborted', 'AbortError')),
    );

    await expect(request('/api/products')).rejects.toThrow('Aborted');
  });

  it('lets the UnauthorizedError of a 401 propagate', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(null, { status: 401 })),
    );

    await expect(request('/api/account')).rejects.toThrow(UnauthorizedError);
  });

  it('lets the ServiceUnavailableError of a 503 propagate', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(null, { status: 503 })),
    );

    await expect(request('/api/account')).rejects.toThrow(
      ServiceUnavailableError,
    );
  });

  it('leaves a 500 to the caller as a response', async () => {
    const response = new Response(null, { status: 500 });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response));

    expect(await request('/api/account')).toBe(response);
  });
});

describe('toFailure', () => {
  it('reports a 429 as rate-limited', () => {
    expect(toFailure(new Response(null, { status: 429 }))).toEqual({
      ok: false,
      reason: 'rate-limited',
    });
  });

  it.each([400, 403, 404, 500])('reports a %i as failed', (status) => {
    expect(toFailure(new Response(null, { status }))).toEqual({
      ok: false,
      reason: 'failed',
    });
  });

  it('reports a missing response as failed', () => {
    expect(toFailure(null)).toEqual({ ok: false, reason: 'failed' });
  });
});
