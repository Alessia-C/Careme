import { useEffect } from 'react';
import { listenForLogout } from '@/lib/auth/logoutChannel';
import { useEndSession } from '@/hooks/useEndSession/useEndSession';

// Ends this tab's session when another tab logs out.
export function useLogoutSync() {
  const endSession = useEndSession();

  useEffect(() => listenForLogout(endSession), [endSession]);
}
