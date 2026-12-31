import { Outlet, ScrollRestoration } from 'react-router';
import PrivacyPolicyModal from '@/components/PrivacyPolicyModal/PrivacyPolicyModal';
import ServiceUnavailable from '@/components/ServiceUnavailable/ServiceUnavailable';
import useServiceStatusStore from '@/stores/serviceStatusStore';

// Root of the whole route tree, so every page (including /signup) shares it.
// ScrollRestoration resets the scroll to the top on each new location, and
// restores the saved offset on Back and Forward. A replace navigation such as
// the post-login redirect gets a new location key, so it starts at the top.
// When a call finds the service down (see queryClient.ts and authApi.ts) the
// page replaces the app, wherever the user was.
function RootLayout() {
  const isUnavailable = useServiceStatusStore((state) => state.isUnavailable);

  return (
    <>
      <ScrollRestoration />
      {isUnavailable ? <ServiceUnavailable /> : <Outlet />}
      {/* At the root, outside any drawer: a dialog inside another would let
          its events reach the outer one. */}
      <PrivacyPolicyModal />
    </>
  );
}

export default RootLayout;
