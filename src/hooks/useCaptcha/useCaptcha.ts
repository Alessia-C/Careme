import { useState } from 'react';

// State shared by the three forms that carry a captcha: the token of the
// widget and the way to renew it. A token works once, so every form calls
// `reset` after each submit, whatever the outcome. The widget gets
// `resetCount` and `onToken` as props: a counter instead of a ref, so the form
// never reads a ref while rendering.
export function useCaptcha() {
  const [token, setToken] = useState('');
  const [resetCount, setResetCount] = useState(0);

  const reset = () => {
    setToken('');
    setResetCount((count) => count + 1);
  };

  return {
    token,
    hasToken: token !== '',
    onToken: setToken,
    resetCount,
    reset,
  };
}
