import { useEffect } from 'react';
import { setUnauthorizedHandler } from '@/lib/api/unauthorized';
import { useExpireSession } from '@/hooks/useExpireSession/useExpireSession';

// Sends the user to the login when a protected endpoint answers 401.
export function useUnauthorizedHandler() {
  const expireSession = useExpireSession();

  useEffect(
    () => setUnauthorizedHandler(() => void expireSession()),
    [expireSession],
  );
}
