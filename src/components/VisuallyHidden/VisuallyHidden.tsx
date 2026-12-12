import type { ReactNode } from 'react';
import styles from './VisuallyHidden.module.css';

interface VisuallyHiddenProps {
  // The element it renders: a span by default, a heading or a paragraph when
  // the text is one of those for assistive technology.
  as?: 'span' | 'p' | 'h1' | 'h3';
  id?: string;
  role?: 'status';
  // A polite live region that is not a status: for a second one on the page,
  // so `getByRole('status')` still finds the drawer's own.
  ariaLive?: 'polite';
  children?: ReactNode;
}

// Text for assistive technology only: a hint that an aria-describedby points
// to, a heading that the design does not draw, a live region.
const VisuallyHidden = ({
  as: Tag = 'span',
  id,
  role,
  ariaLive,
  children,
}: VisuallyHiddenProps) => (
  <Tag id={id} role={role} aria-live={ariaLive} className={styles.hidden}>
    {children}
  </Tag>
);

export default VisuallyHidden;
