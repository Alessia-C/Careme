import {
  QueryClient,
  QueryClientProvider,
  QueryObserver,
} from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { changeEvent, submitEvent } from '../testEvents';
import useAuthStore from '../../stores/authStore';
import { SAME_PASSWORD_MESSAGE } from '../../../shared/validation';
import { usePasswordEditor } from './usePasswordEditor';

const postMessage = vi.fn();

class FakeBroadcastChannel {
  postMessage = postMessage;
  close = vi.fn();
}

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
    result.current.field('currentPassword').onChange(changeEvent('OldPass1!')),
  );
  act(() =>
    result.current.field('newPassword').onChange(changeEvent('NewPass1!')),
  );
  act(() =>
    result.current.field('confirmPassword').onChange(changeEvent('NewPass1!')),
  );
};

const submit = (result: Editor) =>
  act(() => {
    result.current.handleSubmit(submitEvent());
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
      result.current.field('confirmPassword').onChange(changeEvent('Other1!x')),
    );

    expect(result.current.isValid).toBe(false);
  });

  it('empties the passwords when the form is cancelled', () => {
    const { result } = renderEditor();
    fillValidPasswords(result);

    act(() => result.current.cancel());

    expect(result.current.isEditing).toBe(false);
    expect(result.current.field('currentPassword').value).toBe('');
    expect(result.current.field('newPassword').value).toBe('');
    expect(result.current.field('confirmPassword').value).toBe('');
  });

  it('is dirty as soon as something is typed', () => {
    const { result } = renderEditor();
    act(() => result.current.start());

    act(() =>
      result.current.field('currentPassword').onChange(changeEvent('x')),
    );

    expect(result.current.isDirty).toBe(true);
  });

  describe('a new password equal to the current one', () => {
    const typeSamePasswords = (result: Editor) => {
      act(() => result.current.start());
      act(() =>
        result.current
          .field('currentPassword')
          .onChange(changeEvent('SamePass1!')),
      );
      act(() =>
        result.current.field('newPassword').onChange(changeEvent('SamePass1!')),
      );
      act(() =>
        result.current
          .field('confirmPassword')
          .onChange(changeEvent('SamePass1!')),
      );
    };

    it('makes the form invalid', () => {
      const { result } = renderEditor();

      typeSamePasswords(result);

      expect(result.current.isValid).toBe(false);
    });

    it('has no error while the user is still typing in the field', () => {
      const { result } = renderEditor();

      typeSamePasswords(result);

      expect(result.current.newPasswordError).toBeUndefined();
    });

    it('has the error once the user leaves the field', () => {
      const { result } = renderEditor();
      typeSamePasswords(result);

      act(() => result.current.field('newPassword').onBlur());

      expect(result.current.newPasswordError).toBe(SAME_PASSWORD_MESSAGE);
    });

    it('loses the error when the current password changes', () => {
      const { result } = renderEditor();
      typeSamePasswords(result);
      act(() => result.current.field('newPassword').onBlur());

      act(() =>
        result.current
          .field('currentPassword')
          .onChange(changeEvent('OldPass1!')),
      );

      expect(result.current.newPasswordError).toBeUndefined();
      expect(result.current.isValid).toBe(true);
    });

    it('leaves the policy checklist to a password that is also weak', () => {
      const { result } = renderEditor();
      act(() => result.current.start());
      act(() =>
        result.current.field('currentPassword').onChange(changeEvent('weak')),
      );
      act(() =>
        result.current.field('newPassword').onChange(changeEvent('weak')),
      );

      act(() => result.current.field('newPassword').onBlur());

      expect(result.current.newPasswordError).toBeUndefined();
    });

    it('does not send it', () => {
      const fetchMock = vi.fn();
      vi.stubGlobal('fetch', fetchMock);
      const { result } = renderEditor();
      typeSamePasswords(result);

      submit(result);

      expect(fetchMock).not.toHaveBeenCalled();
    });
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

  it.each([
    ['succeeds', 200],
    ['is refused', 500],
  ])(
    'asks again only the queries it cancelled when the change %s',
    async (_label, status) => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockImplementation(() =>
          Promise.resolve(
            new Response(JSON.stringify({ expires_at: 1790003600 }), {
              status,
            }),
          ),
        ),
      );
      // On screen, both: one still loading when the password is changed (it
      // never answers), one already loaded.
      const loading = vi.fn(() => new Promise<string>(() => {}));
      const loaded = vi.fn(() => Promise.resolve('products'));
      const stopLoading = new QueryObserver(client, {
        queryKey: ['loading'],
        queryFn: loading,
      }).subscribe(() => {});
      const stopLoaded = new QueryObserver(client, {
        queryKey: ['loaded'],
        queryFn: loaded,
        staleTime: Infinity,
      }).subscribe(() => {});
      await waitFor(() =>
        expect(client.getQueryData(['loaded'])).toBe('products'),
      );
      const { result } = renderEditor();
      fillValidPasswords(result);

      submit(result);

      await waitFor(() => expect(loading).toHaveBeenCalledTimes(2));
      await waitFor(() => expect(result.current.isSubmitting).toBe(false));
      expect(loaded).toHaveBeenCalledTimes(1);
      stopLoading();
      stopLoaded();
    },
  );

  it('sets the new expiry before the renewal timer is resumed', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ expires_at: 1790003600 }), {
          status: 200,
        }),
      ),
    );
    const expiryWhenResumed: Array<number | null> = [];
    const unsubscribe = useAuthStore.subscribe((state, previous) => {
      if (previous.isRefreshPaused && !state.isRefreshPaused) {
        expiryWhenResumed.push(state.expiresAt);
      }
    });
    const { result } = renderEditor();
    fillValidPasswords(result);

    submit(result);

    await waitFor(() => expect(result.current.isChanged).toBe(true));
    expect(expiryWhenResumed).toEqual([1790003600]);
    unsubscribe();
  });

  it.each([
    [
      'succeeds',
      () =>
        new Response(JSON.stringify({ expires_at: 1790003600 }), {
          status: 200,
        }),
    ],
    ['is refused', () => new Response(null, { status: 500 })],
  ])(
    'pauses the renewal of the session while the change is sent, and resumes it when it %s',
    async (_label, respond) => {
      let resolveFetch: (response: Response) => void = () => {};
      vi.stubGlobal(
        'fetch',
        vi
          .fn()
          .mockImplementation(
            () => new Promise<Response>((resolve) => (resolveFetch = resolve)),
          ),
      );
      const { result } = renderEditor();
      fillValidPasswords(result);
      expect(useAuthStore.getState().isRefreshPaused).toBe(false);

      submit(result);
      await waitFor(() =>
        expect(useAuthStore.getState().isRefreshPaused).toBe(true),
      );

      await act(async () => resolveFetch(respond()));
      await waitFor(() =>
        expect(useAuthStore.getState().isRefreshPaused).toBe(false),
      );
    },
  );

  it('resumes the renewal even when the request throws', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(null, { status: 401 })),
    );
    const { result } = renderEditor();
    fillValidPasswords(result);

    submit(result);

    await waitFor(() =>
      expect(useAuthStore.getState().isRefreshPaused).toBe(false),
    );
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
