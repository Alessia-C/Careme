import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  apiFetch,
  assertAvailable,
  ServiceUnavailableError,
  UnauthorizedError,
} from './apiFetch';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('apiFetch', () => {
  it('returns the response when the request succeeds', async () => {
    const response = new Response('{}', { status: 200 });
    const fetchMock = vi.fn().mockResolvedValue(response);
    vi.stubGlobal('fetch', fetchMock);

    await expect(apiFetch('/api/products', { method: 'GET' })).resolves.toBe(
      response,
    );
    expect(fetchMock).toHaveBeenCalledWith('/api/products', {
      method: 'GET',
    });
  });

  it('throws UnauthorizedError on 401', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(null, { status: 401 })),
    );

    await expect(apiFetch('/api/products')).rejects.toBeInstanceOf(
      UnauthorizedError,
    );
  });

  it.each([400, 403, 404, 500])('leaves a %i to the caller', async (status) => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(null, { status })),
    );

    const response = await apiFetch('/api/products');

    expect(response.status).toBe(status);
  });

  it.each([502, 503, 504])(
    'throws ServiceUnavailableError on %i',
    async (status) => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue(new Response(null, { status })),
      );

      await expect(apiFetch('/api/products')).rejects.toBeInstanceOf(
        ServiceUnavailableError,
      );
    },
  );
});

describe('assertAvailable', () => {
  it.each([502, 503, 504])('throws on %i', (status) => {
    expect(() => assertAvailable(new Response(null, { status }))).toThrow(
      ServiceUnavailableError,
    );
  });

  // A 401 means "wrong credentials" on /api/auth/*: only apiFetch turns it into
  // UnauthorizedError, so the shared check must leave it alone.
  it.each([200, 204, 400, 401, 403, 404, 429, 500])(
    'does not throw on %i',
    (status) => {
      expect(() =>
        assertAvailable(new Response(null, { status })),
      ).not.toThrow();
    },
  );
});
