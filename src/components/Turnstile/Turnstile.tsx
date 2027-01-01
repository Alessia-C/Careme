import { useEffect, useRef, useState } from 'react';
import Feedback from '@/components/Feedback/Feedback';
import styles from './Turnstile.module.css';
import { loadTurnstile } from '@/lib/captcha/turnstile';

interface TurnstileProps {
  // The token, or '' when there is none (expired, reset or failed).
  onToken: (token: string) => void;
  // Each change asks the widget for a new token (see useCaptcha).
  resetCount: number;
}

// A token is valid once and for five minutes: the form bumps resetCount after
// every submit and the widget asks Cloudflare for a new one.
const Turnstile = ({ onToken, resetCount }: TurnstileProps) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  const [hasFailed, setHasFailed] = useState(false);
  // Read through a ref: the widget is created once, but it must always call the
  // latest onToken.
  const onTokenRef = useRef(onToken);
  useEffect(() => {
    onTokenRef.current = onToken;
  });

  useEffect(() => {
    if (resetCount > 0 && widgetIdRef.current) {
      window.turnstile?.reset(widgetIdRef.current);
    }
  }, [resetCount]);

  useEffect(() => {
    const container = containerRef.current;
    const siteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY;
    if (!container || !siteKey) {
      // Without a site key no token can ever arrive: say so instead of leaving
      // a form that never enables its button.
      setHasFailed(true);
      return;
    }

    const fail = () => {
      onTokenRef.current('');
      setHasFailed(true);
    };
    let isCancelled = false;
    loadTurnstile()
      .then((turnstile) => {
        if (isCancelled) {
          return;
        }
        widgetIdRef.current = turnstile.render(container, {
          sitekey: siteKey,
          appearance: 'interaction-only',
          language: 'en',
          callback: (token) => onTokenRef.current(token),
          'expired-callback': () => onTokenRef.current(''),
          'error-callback': fail,
        });
      })
      .catch(() => {
        if (!isCancelled) {
          fail();
        }
      });

    return () => {
      isCancelled = true;
      if (widgetIdRef.current) {
        window.turnstile?.remove(widgetIdRef.current);
        widgetIdRef.current = null;
      }
    };
  }, []);

  return (
    <>
      <div role="group" aria-label="Security check" className={styles.group}>
        <div ref={containerRef} className={styles.container} />
      </div>
      {hasFailed && (
        <Feedback
          status="error"
          title="Security check not available"
          description="Reload the page and try again."
        />
      )}
    </>
  );
};

export default Turnstile;
