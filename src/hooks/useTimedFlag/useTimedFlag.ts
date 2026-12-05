import { useEffect, useState } from 'react';
import { FEEDBACK_AUTO_CLOSE_MS } from '../../lib/feedbackMessages';

// A flag that turns itself off after `delayMs`, for a message that confirms
// something and must not stay on the page. Setting it again restarts the wait.
// The setter is stable, like the one of useState.
export function useTimedFlag(delayMs = FEEDBACK_AUTO_CLOSE_MS) {
  const [isOn, setIsOn] = useState(false);

  useEffect(() => {
    if (!isOn) return;
    const timer = setTimeout(() => setIsOn(false), delayMs);
    return () => clearTimeout(timer);
  }, [isOn, delayMs]);

  return [isOn, setIsOn] as const;
}
