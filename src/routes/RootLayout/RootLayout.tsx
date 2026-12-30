import { Outlet, ScrollRestoration } from 'react-router';
import PrivacyPolicyModal from '@/components/PrivacyPolicyModal/PrivacyPolicyModal';

// Root of the whole route tree, so every page (including /signup) shares it.
// ScrollRestoration resets the scroll to the top on each new location, and
// restores the saved offset on Back and Forward. A replace navigation such as
// the post-login redirect gets a new location key, so it starts at the top.
function RootLayout() {
  return (
    <>
      <ScrollRestoration />
      <Outlet />
      {/* At the root, outside any drawer: a dialog inside another would let
          its events reach the outer one. */}
      <PrivacyPolicyModal />
    </>
  );
}

export default RootLayout;
