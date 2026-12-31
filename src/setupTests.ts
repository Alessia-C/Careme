import '@testing-library/jest-dom';
import type { TurnstileOptions } from '@/lib/captcha/turnstile';

// Cloudflare is never reached from the tests: a fake widget hands out a token
// right after it is rendered or reset, as the real one does once it has run.
// The tests of the widget itself replace window.turnstile with their own.
let renderedOptions: TurnstileOptions | null = null;
const giveToken = () =>
  queueMicrotask(() => renderedOptions?.callback('captcha-token'));

// Some suites (api/, scripts/) run in the node environment, without a window.
if (typeof window !== 'undefined') {
  window.turnstile = {
    render: (_container, options) => {
      renderedOptions = options;
      giveToken();
      return 'test-widget';
    },
    reset: giveToken,
    remove: () => {
      renderedOptions = null;
    },
  };
}
