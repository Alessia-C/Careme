import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import VisuallyHiddenStatus from '@/components/VisuallyHiddenStatus/VisuallyHiddenStatus';
import Button from '@/components/Button/Button';
import { useEndSession } from '@/hooks/useEndSession/useEndSession';
import { logout } from '@/lib/auth/authApi';
import { broadcastLogout } from '@/lib/auth/logoutChannel';
import useAuthStore from '@/stores/authStore';
import ProfileDrawer from '@/routes/AppLayout/components/ProfileDrawer/ProfileDrawer';
import UserBadge from '@/routes/AppLayout/components/UserBadge/UserBadge';
import styles from './AppHeader.module.css';

// Logo and logout icon are CSS masks, so they take their color from the
// design tokens (logo) or from the text (icon) and not from the SVG files.
// role="img" + aria-label keep the logo readable as "Careme".
function AppHeader() {
  const user = useAuthStore((state) => state.user);
  const endSession = useEndSession();
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  // A new key remounts the drawer, so it starts in view mode every time it
  // opens. It is not remounted on close: the native dialog gives the focus
  // back to the badge that opened it.
  const [profileKey, setProfileKey] = useState(0);
  const openProfile = () => {
    setProfileKey((key) => key + 1);
    setIsProfileOpen(true);
  };
  // onSettled, not onSuccess: even if the request failed the user asked to
  // leave, so the local session is dropped anyway (shared devices). The login
  // page is told whether the server confirmed it, because if not the HttpOnly
  // cookie (which scripts cannot delete) may still be in the browser.
  const { mutate, isPending } = useMutation({
    mutationFn: logout,
    onSettled: (result) => {
      const reason = result?.ok === true ? 'signed-out' : 'unconfirmed';
      endSession(reason);
      broadcastLogout(reason);
    },
  });

  // The drawer is a sibling of the header, not inside it: a <dialog> is not
  // part of the banner landmark.
  return (
    <>
      <header className={styles.header}>
        <span role="img" aria-label="Careme" className={styles.logo} />
        {/* Always in the DOM: screen readers announce text changes of a live
          region that already exists, not one that appears with its text. */}
        <VisuallyHiddenStatus>
          {isPending ? 'Logging out…' : ''}
        </VisuallyHiddenStatus>
        <div className={styles.actions}>
          {user && (
            <UserBadge
              firstName={user.firstName}
              lastName={user.lastName}
              email={user.email}
              onClick={openProfile}
            />
          )}
          <Button
            label="Logout"
            variant="secondary"
            appearance="text"
            icon={<span aria-hidden="true" className={styles.icon} />}
            // aria-disabled, not disabled: a disabled button that has focus
            // loses it, and keyboard and screen reader users would start over.
            aria-disabled={isPending}
            onClick={() => {
              if (!isPending) {
                mutate();
              }
            }}
          />
        </div>
      </header>
      {user && (
        <ProfileDrawer
          key={profileKey}
          open={isProfileOpen}
          onClose={() => setIsProfileOpen(false)}
        />
      )}
    </>
  );
}

export default AppHeader;
