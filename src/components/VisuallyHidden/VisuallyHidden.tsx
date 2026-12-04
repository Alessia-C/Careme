import type { ReactNode } from 'react';
import styles from './VisuallyHidden.module.css';

interface VisuallyHiddenProps {
  // The element it renders: a span by default, a heading or a paragraph when
  // the text is one of those for assistive technology.
  as?: 'span' | 'p' | 'h3';
  id?: string;
  role?: 'status';
  children?: ReactNode;
}

// Text for assistive technology only: a hint that an aria-describedby points
// to, a heading that the design does not draw, a live region.
const VisuallyHidden = ({
  as: Tag = 'span',
  id,
  role,
  children,
}: VisuallyHiddenProps) => (
  <Tag id={id} role={role} className={styles.hidden}>
    {children}
  </Tag>
);

export default VisuallyHidden;
