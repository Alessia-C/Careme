import { vi } from 'vitest';
import type { TurnstileOptions } from '@/lib/captcha/turnstile';

// For the tests of a form: replaces the fake of setupTests.ts with one that the
// test controls. With `givesToken: false` the widget renders but never hands
// out a token, as while the check has not finished. `reset` is a spy. Call
// `restore` in afterEach.
export function stubTurnstile({ givesToken }: { givesToken: boolean }) {
  const original = window.turnstile;
  let options: TurnstileOptions | null = null;
  const giveToken = () => {
    if (givesToken) {
      queueMicrotask(() => options?.callback('captcha-token'));
    }
  };
  const reset = vi.fn(giveToken);
  window.turnstile = {
    render: (_container, renderOptions) => {
      options = renderOptions;
      giveToken();
      return 'test-widget';
    },
    reset,
    remove: () => {},
  };
  return {
    reset,
    restore: () => {
      window.turnstile = original;
    },
  };
}
