import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ChangeEvent, ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACCOUNT_QUERY_KEY, type Account } from '../../lib/accountApi';
import useAuthStore from '../../stores/authStore';
import { useProfileEditor } from './useProfileEditor';

const account: Account = {
  firstName: 'Jane',
  lastName: 'Doe',
  email: 'jane@example.com',
};

const saved = {
  account: { first_name: 'Janet', last_name: 'Roe', email: 'jane@example.com' },
};

const typed = (value: string) =>
  ({ target: { value } }) as ChangeEvent<HTMLInputElement>;

let client: QueryClient;

// null is an account that has not loaded: undefined would pick the default.
const renderEditor = (current: Account | null = account) => {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return renderHook(({ value }) => useProfileEditor(value), {
    wrapper,
    initialProps: { value: current ?? undefined },
  });
};

beforeEach(() => {
  client = new QueryClient();
  useAuthStore
    .getState()
    .setSession(
      { id: 'u1', email: account.email, firstName: 'Jane', lastName: 'Doe' },
      'user',
      1790000000,
    );
});

afterEach(() => {
  vi.unstubAllGlobals();
  useAuthStore.setState({ user: null, role: null, expiresAt: null });
});

describe('useProfileEditor', () => {
  it('starts in view mode', () => {
    const { result } = renderEditor();
    expect(result.current.isEditing).toBe(false);
    expect(result.current.isDirty).toBe(false);
  });

  it('opens the form filled with the current names', () => {
    const { result } = renderEditor();

    act(() => result.current.start());

    expect(result.current.isEditing).toBe(true);
    expect(result.current.field('firstName').value).toBe('Jane');
    expect(result.current.field('lastName').value).toBe('Doe');
    expect(result.current.isDirty).toBe(false);
  });

  it('does not open without the account', () => {
    const { result } = renderEditor(null);

    act(() => result.current.start());

    expect(result.current.isEditing).toBe(false);
  });

  it('is dirty after a change and invalid with an empty name', () => {
    const { result } = renderEditor();
    act(() => result.current.start());

    act(() => result.current.field('firstName').onChange(typed('')));

    expect(result.current.isDirty).toBe(true);
    expect(result.current.isValid).toBe(false);
  });

  it('goes back to view mode on cancel', () => {
    const { result } = renderEditor();
    act(() => result.current.start());

    act(() => result.current.cancel());

    expect(result.current.isEditing).toBe(false);
  });

  it('forgets the changes when it is opened again', () => {
    const { result } = renderEditor();
    act(() => result.current.start());
    act(() => result.current.field('firstName').onChange(typed('Changed')));
    act(() => result.current.cancel());

    act(() => result.current.start());

    expect(result.current.field('firstName').value).toBe('Jane');
    expect(result.current.isDirty).toBe(false);
  });

  it('saves only the names, then updates the cache and the session', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify(saved), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderEditor();
    act(() => result.current.start());
    act(() => result.current.field('firstName').onChange(typed('Janet')));
    act(() => result.current.field('lastName').onChange(typed('Roe')));

    act(() => {
      result.current.handleSubmit({
        preventDefault: () => {},
      } as Parameters<typeof result.current.handleSubmit>[0]);
    });

    await waitFor(() => expect(result.current.isUpdated).toBe(true));
    expect(fetchMock).toHaveBeenCalledWith('/api/account', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ first_name: 'Janet', last_name: 'Roe' }),
    });
    expect(result.current.isEditing).toBe(false);
    expect(client.getQueryData(ACCOUNT_QUERY_KEY)).toEqual({
      firstName: 'Janet',
      lastName: 'Roe',
      email: 'jane@example.com',
    });
    const { user, expiresAt } = useAuthStore.getState();
    expect(user).toMatchObject({ firstName: 'Janet', lastName: 'Roe' });
    expect(expiresAt).toBe(1790000000);
  });

  it('stays in edit mode with the values when the save fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(null, { status: 500 })),
    );
    const { result } = renderEditor();
    act(() => result.current.start());
    act(() => result.current.field('firstName').onChange(typed('Janet')));

    act(() => {
      result.current.handleSubmit({
        preventDefault: () => {},
      } as Parameters<typeof result.current.handleSubmit>[0]);
    });

    await waitFor(() => expect(result.current.errorReason).toBe('failed'));
    expect(result.current.isEditing).toBe(true);
    expect(result.current.field('firstName').value).toBe('Janet');
    expect(result.current.isUpdated).toBe(false);
    expect(useAuthStore.getState().user?.firstName).toBe('Jane');
  });

  it('does not send an invalid form', () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderEditor();
    act(() => result.current.start());
    act(() => result.current.field('firstName').onChange(typed('')));

    act(() => {
      result.current.handleSubmit({
        preventDefault: () => {},
      } as Parameters<typeof result.current.handleSubmit>[0]);
    });

    expect(fetchMock).not.toHaveBeenCalled();
  });
});
