import { useEffect, useRef } from 'react';
import AuthLayout from '../AuthLayout/AuthLayout';

interface AuthMessageProps {
  title: string;
  heading: string;
  description: string;
  // Page-specific class on the card, for its mobile height.
  panelClassName?: string;
}

// Confirmation screen that replaces a form once it succeeds. The form is gone,
// so focus moves to the new heading: screen reader users hear the outcome
// instead of losing their place.
const AuthMessage = ({
  title,
  heading,
  description,
  panelClassName,
}: AuthMessageProps) => {
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <AuthLayout
      headingRef={headingRef}
      panelClassName={panelClassName}
      info={{ title, heading, description }}
    />
  );
};

export default AuthMessage;
