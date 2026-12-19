import * as Sentry from '@sentry/react';

const dsn = import.meta.env.VITE_SENTRY_DSN;

// Breadcrumb fields where the SDK records a URL (navigation, fetch, XHR).
const BREADCRUMB_URL_KEYS = ['from', 'to', 'url'];

// The password reset link carries the recovery tokens in the URL fragment, and
// the SDK records URLs on its own: no fragment may leave the browser.
function stripFragment(url: string): string {
  return url.split('#', 1)[0];
}

export function scrubBreadcrumb(
  breadcrumb: Sentry.Breadcrumb,
): Sentry.Breadcrumb {
  if (!breadcrumb.data) {
    return breadcrumb;
  }
  const data = { ...breadcrumb.data };
  for (const key of BREADCRUMB_URL_KEYS) {
    const value: unknown = data[key];
    if (typeof value === 'string') {
      data[key] = stripFragment(value);
    }
  }
  return { ...breadcrumb, data };
}

// Covers what the breadcrumb hook does not: the page URL of the event, and the
// stack frames, which the SDK points at the page URL when an error has no file.
export function scrubEvent(event: Sentry.ErrorEvent): Sentry.ErrorEvent {
  if (event.request?.url) {
    event.request.url = stripFragment(event.request.url);
  }
  const frames =
    event.exception?.values?.flatMap(
      (value) => value.stacktrace?.frames ?? [],
    ) ?? [];
  for (const frame of frames) {
    if (frame.filename) {
      frame.filename = stripFragment(frame.filename);
    }
    if (frame.abs_path) {
      frame.abs_path = stripFragment(frame.abs_path);
    }
  }
  return event;
}

export function initSentry(): void {
  // Senza DSN (unit test, E2E in CI) Sentry resta spento.
  if (!dsn) return;

  Sentry.init({
    dsn,
    environment: import.meta.env.VITE_VERCEL_ENV ?? import.meta.env.MODE,
    dataCollection: { userInfo: false },
    beforeBreadcrumb: scrubBreadcrumb,
    beforeSend: scrubEvent,
    initialScope: { tags: { runtime: 'frontend' } },
  });
}

// Off in production, so that a link cannot use up the Sentry quota. A build that
// does not say which environment it is in counts as production.
function isTestErrorAllowed(): boolean {
  return import.meta.env.DEV || import.meta.env.VITE_VERCEL_ENV === 'preview';
}

/** Errore di prova deliberato: /?sentry-test=1, solo in locale e in preview */
export function maybeThrowTestError(): void {
  if (!isTestErrorAllowed()) return;

  if (new URLSearchParams(window.location.search).has('sentry-test')) {
    setTimeout(() => {
      throw new Error('Sentry frontend test error');
    });
  }
}
