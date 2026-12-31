import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TurnstileApi, TurnstileOptions } from '@/lib/captcha/turnstile';
import Turnstile from './Turnstile';

const WIDGET_ID = 'widget-1';

let options: TurnstileOptions;
const api: TurnstileApi = {
  render: vi.fn((_container: HTMLElement, renderOptions: TurnstileOptions) => {
    options = renderOptions;
    return WIDGET_ID;
  }),
  reset: vi.fn(),
  remove: vi.fn(),
};

beforeEach(() => {
  vi.stubEnv('VITE_TURNSTILE_SITE_KEY', 'site-key');
  window.turnstile = api;
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  delete window.turnstile;
});

const renderWidget = async (onToken = vi.fn()) => {
  const view = render(<Turnstile onToken={onToken} resetCount={0} />);
  await waitFor(() => expect(api.render).toHaveBeenCalled());
  return { onToken, ...view };
};

describe('Turnstile', () => {
  it('renders the widget with the site key and the interaction-only mode', async () => {
    await renderWidget();

    expect(api.render).toHaveBeenCalledWith(
      expect.any(HTMLElement),
      expect.objectContaining({
        sitekey: 'site-key',
        appearance: 'interaction-only',
      }),
    );
  });

  it('puts the widget in a group named "Security check"', async () => {
    await renderWidget();

    const group = screen.getByRole('group', { name: 'Security check' });
    expect(api.render).toHaveBeenCalledWith(
      group.firstElementChild,
      expect.anything(),
    );
  });

  it('passes the token to onToken', async () => {
    const { onToken } = await renderWidget();

    act(() => options.callback('token-1'));

    expect(onToken).toHaveBeenCalledWith('token-1');
  });

  it('clears the token when it expires', async () => {
    const { onToken } = await renderWidget();

    act(() => options['expired-callback']());

    expect(onToken).toHaveBeenCalledWith('');
  });

  it('resets the widget when resetCount changes, and not before', async () => {
    const { onToken, rerender } = await renderWidget();
    expect(api.reset).not.toHaveBeenCalled();

    rerender(<Turnstile onToken={onToken} resetCount={1} />);

    expect(api.reset).toHaveBeenCalledWith(WIDGET_ID);
  });

  it('removes the widget on unmount', async () => {
    const { unmount } = render(<Turnstile onToken={vi.fn()} resetCount={0} />);
    await waitFor(() => expect(api.render).toHaveBeenCalled());

    unmount();

    expect(api.remove).toHaveBeenCalledWith(WIDGET_ID);
  });

  it('shows an alert and clears the token when the widget reports an error', async () => {
    const { onToken } = await renderWidget();

    act(() => options['error-callback']());

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /security check/i,
    );
    expect(onToken).toHaveBeenCalledWith('');
  });

  it('shows an alert when the Turnstile script cannot be loaded', async () => {
    delete window.turnstile;
    // jsdom does not load scripts: the script is caught and its error event is
    // sent by hand.
    const scripts: HTMLScriptElement[] = [];
    vi.spyOn(document.head, 'appendChild').mockImplementation((node) => {
      scripts.push(node as HTMLScriptElement);
      return node;
    });
    render(<Turnstile onToken={vi.fn()} resetCount={0} />);
    await waitFor(() => expect(scripts).toHaveLength(1));

    act(() => scripts[0].dispatchEvent(new Event('error')));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('shows an alert and does not load the script when the site key is missing', async () => {
    delete window.turnstile;
    vi.stubEnv('VITE_TURNSTILE_SITE_KEY', '');

    render(<Turnstile onToken={vi.fn()} resetCount={0} />);

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(api.render).not.toHaveBeenCalled();
  });
});
