import { Outlet } from 'react-router';
import { useLogoutSync } from '../../hooks/useLogoutSync/useLogoutSync';
import { useSessionRefresh } from '../../hooks/useSessionRefresh/useSessionRefresh';
import { useUnauthorizedHandler } from '../../hooks/useUnauthorizedHandler/useUnauthorizedHandler';
import LegalFooter from '@/components/LegalFooter/LegalFooter';
import AppHeader from './components/AppHeader/AppHeader';
import styles from './AppLayout.module.css';

// Shell for the protected routes. The skip link is the first focusable
// element, so keyboard users can jump straight to the page content.
function AppLayout() {
  useLogoutSync();
  useSessionRefresh();
  useUnauthorizedHandler();

  return (
    <>
      <a href="#main" className={styles.skipLink}>
        Skip to content
      </a>
      <AppHeader />
      <main id="main" tabIndex={-1} className={styles.main}>
        <Outlet />
      </main>
      <LegalFooter />
    </>
  );
}

export default AppLayout;
