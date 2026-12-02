import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ChangeEvent, ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import useAuthStore from '../../stores/authStore';
import { usePasswordEditor } from './usePasswordEditor';

const postMessage = vi.fn();

class FakeBroadcastChannel {
  postMessage = postMessage;
  close = vi.fn();
}

const typed = (value: string) =>
  ({ target: { value } }) as ChangeEvent<HTMLInputElement>;

const submitEvent = { preventDefault: () => {} };

let client: QueryClient;

const renderEditor = () => {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return renderHook(() => usePasswordEditor(), { wrapper });
};

type Editor = ReturnType<typeof renderEditor>['result'];

const fillValidPasswords = (result: Editor) => {
  act(() => result.current.start());
  act(() =>
    result.current.field('currentPassword').onChange(typed('OldPass1!')),
  );
  act(() => result.current.field('newPassword').onChange(typed('NewPass1!')));
  act(() =>
    result.current.field('confirmPassword').onChange(typed('NewPass1!')),
  );
};

const submit = (result: Editor) =>
  act(() => {
    result.current.handleSubmit(
      submitEvent as Parameters<typeof result.current.handleSubmit>[0],
    );
  });

beforeEach(() => {
  client = new QueryClient();
  vi.stubGlobal('BroadcastChannel', FakeBroadcastChannel);
  useAuthStore.setState({ expiresAt: 1790000000 });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  useAuthStore.setState({ expiresAt: null });
});

describe('usePasswordEditor', () => {
  it('starts in view mode, then opens an empty form', () => {
    const { result } = renderEditor();
    expect(result.current.isEditing).toBe(false);

    act(() => result.current.start());

    expect(result.current.isEditing).toBe(true);
    expect(result.current.field('currentPassword').value).toBe('');
    expect(result.current.isDirty).toBe(false);
    expect(result.current.isValid).toBe(false);
  });

  it('is valid only with a policy-compliant password that is confirmed', () => {
    const { result } = renderEditor();
    fillValidPasswords(result);
    expect(result.current.isValid).toBe(true);

    act(() =>
      result.current.field('confirmPassword').onChange(typed('Other1!x')),
    );

    expect(result.current.isValid).toBe(false);
  });

  it('is dirty as soon as something is typed', () => {
    const { result } = renderEditor();
    act(() => result.current.start());

    act(() => result.current.field('currentPassword').onChange(typed('x')));

    expect(result.current.isDirty).toBe(true);
  });

  it('does not send an invalid form', () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderEditor();
    act(() => result.current.start());

    submit(result);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('cancels the requests on their way before changing the password', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ expires_at: 1790003600 }), {
          status: 200,
        }),
      ),
    );
    const cancelQueries = vi.spyOn(client, 'cancelQueries');
    const { result } = renderEditor();
    fillValidPasswords(result);

    submit(result);

    await waitFor(() => expect(result.current.isChanged).toBe(true));
    expect(cancelQueries).toHaveBeenCalled();
  });

  it('moves the session to the new expiry and tells the other tabs', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ expires_at: 1790003600 }), {
          status: 200,
        }),
      ),
    );
    const { result } = renderEditor();
    fillValidPasswords(result);

    submit(result);

    await waitFor(() => expect(result.current.isChanged).toBe(true));
    expect(useAuthStore.getState().expiresAt).toBe(1790003600);
    expect(postMessage).toHaveBeenCalledWith(1790003600);
    expect(result.current.isEditing).toBe(false);
  });

  it('empties the passwords after a success', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ expires_at: 1790003600 }), {
          status: 200,
        }),
      ),
    );
    const { result } = renderEditor();
    fillValidPasswords(result);

    submit(result);

    await waitFor(() => expect(result.current.isChanged).toBe(true));
    expect(result.current.field('newPassword').value).toBe('');
    expect(result.current.field('currentPassword').value).toBe('');
  });

  it('reports a wrong current password and keeps what was typed', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          new Response(
            JSON.stringify({ message: 'Current password is incorrect' }),
            { status: 400 },
          ),
        ),
    );
    const { result } = renderEditor();
    fillValidPasswords(result);

    submit(result);

    await waitFor(() =>
      expect(result.current.errorReason).toBe('wrong-password'),
    );
    expect(result.current.isEditing).toBe(true);
    expect(result.current.field('newPassword').value).toBe('NewPass1!');
    expect(useAuthStore.getState().expiresAt).toBe(1790000000);
    expect(postMessage).not.toHaveBeenCalled();
  });

  it('forgets a previous success when it is opened again', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ expires_at: 1790003600 }), {
          status: 200,
        }),
      ),
    );
    const { result } = renderEditor();
    fillValidPasswords(result);
    submit(result);
    await waitFor(() => expect(result.current.isChanged).toBe(true));

    act(() => result.current.start());

    expect(result.current.isChanged).toBe(false);
  });
});
