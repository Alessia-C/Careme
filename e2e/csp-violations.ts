// Console messages about the CSP that the app does not cause. Kept narrow on
// purpose: anything else still counts as a violation of our own policy.
const IGNORED = [
  // Vercel injects the Preview Comments toolbar (script, iframe, inline
  // styles) in preview deployments only, so it is not part of the app.
  'vercel.live',
  // Chromium warns about this while the CSP is report-only. Remove it when the
  // header becomes enforced (it no longer appears then).
  "does not specify a 'report-to'",
  // Inline styles of the toolbar. Their source is the page itself, so they
  // cannot be told from ours by URL: api/_lib/csp-violations.test.ts checks
  // that index.html has no inline style instead.
  'Applying inline style violates',
  'Refused to apply a stylesheet because its hash',
];

// sourceUrl is where the browser says the message comes from.
export function isOwnCspViolation(
  message: string,
  sourceUrl?: string,
): boolean {
  if (!message.includes('Content Security Policy')) return false;
  if (sourceUrl?.includes('vercel.live')) return false;
  return !IGNORED.some((noise) => message.includes(noise));
}
