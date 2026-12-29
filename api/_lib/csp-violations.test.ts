// @vitest-environment node
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { isOwnCspViolation } from '../../e2e/csp-violations';

describe('isOwnCspViolation', () => {
  it('ignores messages that are not about the CSP', () => {
    expect(isOwnCspViolation('Failed to load resource: 404')).toBe(false);
  });

  it('ignores the Vercel Preview Comments toolbar (vercel.live)', () => {
    const message =
      "[Report Only] Refused to load the script 'https://vercel.live/_next-live/feedback/feedback.js' because it violates the following Content Security Policy directive: \"script-src 'self'\".";

    expect(isOwnCspViolation(message)).toBe(false);
  });

  it("ignores the report-only warning about a missing 'report-to'", () => {
    const message =
      "The Content Security Policy 'default-src 'self'' was delivered in report-only mode, but does not specify a 'report-to'; the policy will have no effect.";

    expect(isOwnCspViolation(message)).toBe(false);
  });

  it('keeps a violation caused by the app itself', () => {
    const message =
      '[Report Only] Refused to execute inline script because it violates the following Content Security Policy directive: "script-src \'self\'".';

    expect(isOwnCspViolation(message)).toBe(true);
  });

  it('keeps a violation caused by another external host', () => {
    const message =
      "[Report Only] Refused to load the script 'https://example.com/a.js' because it violates the following Content Security Policy directive: \"script-src 'self'\".";

    expect(isOwnCspViolation(message)).toBe(true);
  });

  it('ignores any message whose source is the Vercel toolbar script', () => {
    const message =
      '[Report Only] Refused to load the frame because it violates the following Content Security Policy directive: "frame-src".';

    expect(
      isOwnCspViolation(
        message,
        'https://vercel.live/_next-live/feedback/feedback.js',
      ),
    ).toBe(false);
  });

  it('ignores the inline styles that Vercel injects in previews', () => {
    const applying =
      "Applying inline style violates the following Content Security Policy directive 'style-src 'self''. Either the 'unsafe-inline' keyword, a hash, or a nonce is required.";
    const refused =
      "[Report Only] Refused to apply a stylesheet because its hash, its nonce, or 'unsafe-inline' does not appear in the style-src directive of the Content Security Policy.";

    expect(isOwnCspViolation(applying)).toBe(false);
    expect(isOwnCspViolation(refused)).toBe(false);
  });

  it('keeps an external stylesheet that the CSP blocks', () => {
    const message =
      "[Report Only] Refused to load the stylesheet 'https://example.com/a.css' because it violates the following Content Security Policy directive: \"style-src 'self'\".";

    expect(isOwnCspViolation(message, 'http://localhost/login')).toBe(true);
  });
});

// The console test ignores inline-style messages on previews because Vercel
// injects its own. That hides an inline style of ours, so the app shell must
// have none: the CSP has no 'unsafe-inline' for styles.
describe('index.html and the CSP style-src', () => {
  const html = readFileSync(
    fileURLToPath(new URL('../../index.html', import.meta.url)),
    'utf8',
  );

  it('has no inline <style> element', () => {
    expect(html).not.toMatch(/<style[\s>]/i);
  });

  it('has no style attribute', () => {
    expect(html).not.toMatch(/\sstyle\s*=/i);
  });
});
