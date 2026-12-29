// @vitest-environment node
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
});
