import type { ReactNode, Ref } from 'react';
import LegalFooter from '@/components/LegalFooter/LegalFooter';
import logo from '../../assets/icons/logo.svg';
import authPanel from '../../assets/images/auth-panel.jpg';
import styles from './AuthLayout.module.css';

interface AuthLayoutProps {
  children?: ReactNode;
  // Lets a page move focus to the heading when its content changes.
  headingRef?: Ref<HTMLHeadingElement>;
  // Id of a message to read together with the heading when it gets focus.
  headingDescribedBy?: string;
  // Page-specific class on the form panel, so each page (or view) can set its
  // own card height from its CSS module.
  panelClassName?: string;
  // The signup form has the policy in its own sentence, so it has no footer.
  hasLegalFooter?: boolean;
  info?: {
    title: string;
    description?: string;
    heading: string;
  };
}

// Shared frame of the public auth pages
const AuthLayout = ({
  info,
  headingRef,
  headingDescribedBy,
  panelClassName,
  hasLegalFooter = true,
  children,
}: AuthLayoutProps) => (
  <main className={styles.page}>
    {info?.title && <title>{info.title}</title>}
    <div className={`${styles.formPanel} ${panelClassName || ''}`}>
      {info && (
        <div className={styles.brand}>
          <img src={logo} alt="Careme" className={styles.logo} />
          <h1
            ref={headingRef}
            tabIndex={-1}
            aria-describedby={headingDescribedBy}
            className={styles.heading}
          >
            {info.heading}
          </h1>
          <p className={styles.description}>{info.description}</p>
        </div>
      )}
      {children}
      {hasLegalFooter && <LegalFooter />}
    </div>
    <aside className={styles.imagePanel}>
      <img src={authPanel} alt="" className={styles.image} />
    </aside>
  </main>
);

export default AuthLayout;
