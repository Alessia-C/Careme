// Explicit rendering: the page decides when and where the widget appears. The
// script comes from Cloudflare (no npm package), so the CSP must allow
// https://challenges.cloudflare.com in script-src and frame-src.
const SCRIPT_SRC =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

export interface TurnstileOptions {
  sitekey: string;
  appearance: 'always' | 'execute' | 'interaction-only';
  language: string;
  callback: (token: string) => void;
  'expired-callback': () => void;
  'error-callback': () => void;
}

// Only the members of the Turnstile API that this app uses.
export interface TurnstileApi {
  render: (container: HTMLElement, options: TurnstileOptions) => string;
  reset: (widgetId: string) => void;
  remove: (widgetId: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

// Kept so that every form on the page shares one script tag.
let pendingLoad: Promise<TurnstileApi> | null = null;

function appendScript(): Promise<TurnstileApi> {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT_SRC;
    script.async = true;
    script.addEventListener('load', () => {
      if (window.turnstile) {
        resolve(window.turnstile);
      } else {
        script.remove();
        reject(new Error('Turnstile script loaded without its API'));
      }
    });
    script.addEventListener('error', () => {
      // Removed so that a later call can try again.
      script.remove();
      reject(new Error('Turnstile script failed to load'));
    });
    document.head.appendChild(script);
  });
}

export function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) {
    return Promise.resolve(window.turnstile);
  }
  if (!pendingLoad) {
    pendingLoad = appendScript().catch((error: unknown) => {
      pendingLoad = null;
      throw error;
    });
  }
  return pendingLoad;
}
