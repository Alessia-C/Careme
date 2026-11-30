// Tokens that the emailed link leaves in the URL fragment. The page reads them
// once, keeps them in memory and removes the fragment from the address bar:
// they are never stored or sent anywhere but the reset endpoint.
export interface RecoveryTokens {
  accessToken: string;
  refreshToken: string;
}

// Null when the fragment holds no usable pair: missing, malformed, or an error
// from Supabase (for example an expired link, which sends error= and no tokens).
export function parseRecoveryFragment(hash: string): RecoveryTokens | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const accessToken = params.get('access_token')?.trim();
  const refreshToken = params.get('refresh_token')?.trim();
  return accessToken && refreshToken ? { accessToken, refreshToken } : null;
}
