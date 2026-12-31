// @vitest-environment node
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));

interface HeaderRule {
  source: string;
  headers: { key: string; value: string }[];
}

const config: { headers: HeaderRule[] } = JSON.parse(
  readFileSync(join(ROOT, 'vercel.json'), 'utf8'),
);

// While the CSP is checked on a preview this is the report-only header; it
// becomes 'Content-Security-Policy' once the console shows no violation.
const CSP_HEADER = 'Content-Security-Policy-Report-Only';
// The Sentry ingest host of the project (the DSN host, not a secret). vercel.json
// cannot read env vars, so the host is written there: change both together.
const SENTRY_INGEST = 'https://o4512216560107520.ingest.de.sentry.io';
// Cloudflare Turnstile (the captcha of login, signup and recover): its script
// and the iframe of the widget.
const TURNSTILE_ORIGIN = 'https://challenges.cloudflare.com';

function headersOf(source: string): Record<string, string> {
  const rule = config.headers.find((item) => item.source === source);
  if (!rule) {
    throw new Error(`No headers rule for ${source}`);
  }
  return Object.fromEntries(rule.headers.map(({ key, value }) => [key, value]));
}

function directive(csp: string, name: string): string[] {
  const found = csp
    .split(';')
    .map((part) => part.trim().split(/\s+/))
    .find(([directiveName]) => directiveName === name);
  return found ? found.slice(1) : [];
}

describe('security headers in vercel.json', () => {
  const all = () => headersOf('/(.*)');

  it.each([
    ['Strict-Transport-Security', 'max-age=63072000; includeSubDomains'],
    ['X-Content-Type-Options', 'nosniff'],
    ['X-Frame-Options', 'DENY'],
  ])('sends %s on every route', (key, value) => {
    expect(all()[key]).toBe(value);
  });

  it('sends a Permissions-Policy that turns off the unused features', () => {
    const policy = all()['Permissions-Policy'];

    for (const feature of ['camera', 'microphone', 'geolocation']) {
      expect(policy).toContain(`${feature}=()`);
    }
  });

  it('sends a CSP that forbids framing and inline scripts', () => {
    const csp = all()[CSP_HEADER];

    expect(csp).toBeDefined();
    expect(directive(csp, 'default-src')).toEqual(["'self'"]);
    expect(directive(csp, 'frame-ancestors')).toEqual(["'none'"]);
    expect(directive(csp, 'script-src')).toEqual(["'self'", TURNSTILE_ORIGIN]);
    expect(directive(csp, 'base-uri')).toEqual(["'self'"]);
    expect(directive(csp, 'form-action')).toEqual(["'self'"]);
    expect(csp).not.toContain("'unsafe-inline'");
    expect(csp).not.toContain("'unsafe-eval'");
  });

  it('allows the Sentry ingest host and no font origin in the CSP', () => {
    const csp = all()[CSP_HEADER];

    expect(directive(csp, 'connect-src')).toEqual(["'self'", SENTRY_INGEST]);
    expect(directive(csp, 'style-src')).toEqual(["'self'"]);
    expect(directive(csp, 'font-src')).toEqual(["'self'"]);
    expect(csp).not.toMatch(/googleapis|gstatic/);
  });

  it('allows Turnstile to load its script and its iframe, and nothing else', () => {
    const csp = all()[CSP_HEADER];

    expect(directive(csp, 'script-src')).toContain(TURNSTILE_ORIGIN);
    expect(directive(csp, 'frame-src')).toEqual([TURNSTILE_ORIGIN]);
    for (const name of ['default-src', 'connect-src', 'img-src', 'style-src']) {
      expect(directive(csp, name)).not.toContain(TURNSTILE_ORIGIN);
    }
  });

  it('caches the fingerprinted files in /assets for a year', () => {
    expect(headersOf('/assets/(.*)')['Cache-Control']).toBe(
      'public, max-age=31536000, immutable',
    );
  });

  it('keeps Referrer-Policy: no-referrer on /reset-password only', () => {
    expect(headersOf('/reset-password')['Referrer-Policy']).toBe('no-referrer');
    expect(all()['Referrer-Policy']).toBeUndefined();
  });
});
