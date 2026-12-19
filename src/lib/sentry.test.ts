import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { maybeThrowTestError, scrubBreadcrumb, scrubEvent } from './sentry';

// Everything the SDK would have sent over the network, serialized.
const sent = vi.hoisted((): string[] => []);

// The real SDK, with a transport that keeps the envelopes instead of sending
// them: the test sees exactly what would reach Sentry.
vi.mock('@sentry/react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@sentry/react')>();
  return {
    ...actual,
    init: (options: Parameters<typeof actual.init>[0]) =>
      actual.init({
        ...options,
        transport: () => ({
          send: async (envelope) => {
            sent.push(JSON.stringify(envelope));
            return {};
          },
          flush: async () => true,
        }),
      }),
  };
});

const FRAGMENT = '#access_token=SECRET_ACCESS&refresh_token=SECRET_REFRESH';

describe('scrubBreadcrumb', () => {
  it('removes the fragment from every URL field', () => {
    const breadcrumb = scrubBreadcrumb({
      category: 'navigation',
      data: {
        from: `/reset-password${FRAGMENT}`,
        to: `/login${FRAGMENT}`,
        url: `https://app.example/reset-password${FRAGMENT}`,
      },
    });

    expect(breadcrumb.data).toEqual({
      from: '/reset-password',
      to: '/login',
      url: 'https://app.example/reset-password',
    });
  });

  it('keeps the query string and the other fields', () => {
    const breadcrumb = scrubBreadcrumb({
      category: 'fetch',
      data: { url: '/api/products?page=2', status_code: 200 },
    });

    expect(breadcrumb.data).toEqual({
      url: '/api/products?page=2',
      status_code: 200,
    });
  });

  it('returns a breadcrumb without data unchanged', () => {
    const breadcrumb = { category: 'ui.click', message: 'button' };

    expect(scrubBreadcrumb(breadcrumb)).toBe(breadcrumb);
  });
});

describe('scrubEvent', () => {
  it('removes the fragment from the page URL and the stack frames', () => {
    const url = `https://app.example/reset-password${FRAGMENT}`;
    const event = scrubEvent({
      type: undefined,
      request: { url },
      exception: {
        values: [
          { stacktrace: { frames: [{ filename: url, abs_path: url }] } },
        ],
      },
    });

    expect(JSON.stringify(event)).not.toContain('SECRET');
    expect(event.request?.url).toBe('https://app.example/reset-password');
  });

  it('accepts an event with no URL and no exception', () => {
    const event = { type: undefined, message: 'plain message' };

    expect(scrubEvent(event)).toEqual(event);
  });
});

describe('maybeThrowTestError', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.history.replaceState(null, '', '/?sentry-test=1');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    window.history.replaceState(null, '', '/');
  });

  it.each([
    { dev: true, vercelEnv: '' },
    { dev: false, vercelEnv: 'preview' },
  ])('throws with DEV=$dev and env "$vercelEnv"', ({ dev, vercelEnv }) => {
    vi.stubEnv('DEV', dev);
    vi.stubEnv('VITE_VERCEL_ENV', vercelEnv);

    maybeThrowTestError();

    expect(() => vi.runAllTimers()).toThrow('Sentry frontend test error');
  });

  // A build with no VITE_VERCEL_ENV counts as production.
  it.each(['production', ''])(
    'does nothing in a build with env "%s"',
    (vercelEnv) => {
      vi.stubEnv('DEV', false);
      vi.stubEnv('VITE_VERCEL_ENV', vercelEnv);

      maybeThrowTestError();

      expect(vi.getTimerCount()).toBe(0);
    },
  );
});

describe('initSentry', () => {
  beforeAll(async () => {
    vi.stubEnv('VITE_SENTRY_DSN', 'https://public@sentry.invalid/1');
    // The DSN is read when the module loads.
    vi.resetModules();
    window.history.replaceState(null, '', `/reset-password${FRAGMENT}`);
    const { initSentry } = await import('./sentry');
    initSentry();
  });

  afterAll(async () => {
    const { close } = await import('@sentry/react');
    await close();
    vi.unstubAllEnvs();
    window.history.replaceState(null, '', '/');
  });

  it('never sends the recovery tokens, before or after the URL is cleaned', async () => {
    const sdk = await import('@sentry/react');

    sdk.captureException(new Error('while the tokens are in the URL'));
    window.history.replaceState(null, '', '/reset-password');
    sdk.captureException(new Error('after the tokens are removed'));
    await sdk.flush(1000);

    const payloads = sent.join('\n');
    expect(payloads).toContain('while the tokens are in the URL');
    expect(payloads).toContain('after the tokens are removed');
    // The navigation breadcrumb is there, without the fragment.
    expect(payloads).toContain('"from":"/reset-password"');
    expect(payloads).not.toContain('SECRET');
  });
});
