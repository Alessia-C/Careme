import type { ReactNode } from 'react';
import VisuallyHidden from '../VisuallyHidden/VisuallyHidden';

interface VisuallyHiddenStatusProps {
  children?: ReactNode;
}

// A live region read out by screen readers and not shown. Keep it in the page
// and change only its text: many screen readers do not announce a region that
// appears already filled.
const VisuallyHiddenStatus = ({ children }: VisuallyHiddenStatusProps) => (
  <VisuallyHidden as="p" role="status">
    {children}
  </VisuallyHidden>
);

export default VisuallyHiddenStatus;
