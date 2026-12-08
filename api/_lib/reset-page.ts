const RESET_PAGE_PATH = '/reset-password';

// The page the emailed link opens. It comes from the environment and never from
// the request: a caller-controlled address would be an open redirect that sends
// the reset token to another site. It must also be in the Redirect URLs of the
// Supabase project, otherwise Supabase ignores it.
export function getResetPageUrl(): string {
  const appUrl = process.env.APP_URL;
  if (!appUrl) {
    throw new Error('Missing APP_URL environment variable');
  }
  return new URL(RESET_PAGE_PATH, appUrl).toString();
}
