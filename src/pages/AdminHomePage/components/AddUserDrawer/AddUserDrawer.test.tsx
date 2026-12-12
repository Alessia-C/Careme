import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AddUserDrawer from './AddUserDrawer';

const created = (recoveryEmailSent = true) =>
  new Response(JSON.stringify({ user: { id: '1' }, recoveryEmailSent }), {
    status: 201,
  });

const mockApi = (answer: () => Response = created) => {
  const fetchMock = vi.fn(() => Promise.resolve(answer()));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

const renderDrawer = () => {
  const onClose = vi.fn();
  const onCreated = vi.fn();
  const queryClient = new QueryClient();
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider
        router={createMemoryRouter([
          {
            path: '/',
            element: (
              <AddUserDrawer open onClose={onClose} onCreated={onCreated} />
            ),
          },
        ])}
      />
    </QueryClientProvider>,
  );
  return { onClose, onCreated, invalidate };
};

const submitButton = () => screen.getByRole('button', { name: 'Create User' });

async function fillValidForm(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('First name*'), 'Anna');
  await user.type(screen.getByLabelText('Last name*'), 'Rossi');
  await user.type(screen.getByLabelText('Email*'), 'anna@example.com');
}

describe('AddUserDrawer', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows the five fields, with User and Active selected', () => {
    renderDrawer();

    expect(
      screen.getByRole('dialog', { name: 'Create User' }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('First name*')).toHaveFocus();
    expect(screen.getByLabelText('Last name*')).toHaveValue('');
    expect(screen.getByLabelText('Email*')).toHaveValue('');
    expect(screen.getByLabelText('Role*')).toHaveValue('user');
    expect(screen.getByLabelText('Status*')).toHaveValue('active');
  });

  it('offers every role and status', () => {
    renderDrawer();
    const options = (label: string) =>
      Array.from(
        (screen.getByLabelText(label) as HTMLSelectElement).options,
      ).map((option) => option.value);

    expect(options('Role*')).toEqual(['user', 'admin']);
    expect(options('Status*')).toEqual(['active', 'blocked']);
  });

  it('keeps the submit button disabled until the form is valid', async () => {
    const user = userEvent.setup();
    renderDrawer();
    expect(submitButton()).toHaveAttribute('aria-disabled', 'true');

    await fillValidForm(user);

    expect(submitButton()).toBeEnabled();
  });

  it('shows an inline error next to each missing or invalid field', async () => {
    const user = userEvent.setup();
    renderDrawer();

    await user.click(screen.getByLabelText('First name*'));
    await user.click(screen.getByLabelText('Last name*'));
    await user.type(screen.getByLabelText('Email*'), 'anna@');
    await user.click(screen.getByLabelText('First name*'));

    expect(screen.getByLabelText('First name*')).toHaveAccessibleDescription(
      'First name is required (max 50 characters)',
    );
    expect(screen.getByLabelText('Last name*')).toHaveAccessibleDescription(
      'Last name is required (max 50 characters)',
    );
    expect(screen.getByLabelText('Email*')).toHaveAccessibleDescription(
      'Enter a valid email address',
    );
  });

  it('creates the user, closes the drawer and refreshes the list', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi();
    const { onClose, onCreated, invalidate } = renderDrawer();

    await user.type(screen.getByLabelText('First name*'), '  Anna ');
    await user.type(screen.getByLabelText('Last name*'), 'Rossi');
    await user.type(screen.getByLabelText('Email*'), 'Anna@Example.com');
    await user.selectOptions(screen.getByLabelText('Role*'), 'admin');
    await user.click(submitButton());

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe('/api/users');
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({
      first_name: 'Anna',
      last_name: 'Rossi',
      email: 'anna@example.com',
      role: 'admin',
      status: 'active',
    });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['users', 'list'] });
    expect(onCreated).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'success',
        title: 'User created successfully',
      }),
    );
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('warns when the email to set the password was not sent', async () => {
    const user = userEvent.setup();
    mockApi(() => created(false));
    const { onCreated } = renderDrawer();

    await fillValidForm(user);
    await user.click(submitButton());

    await waitFor(() => expect(onCreated).toHaveBeenCalledTimes(1));
    expect(onCreated.mock.calls[0]?.[0]).toMatchObject({ status: 'info' });
  });

  it('can be submitted with the Enter key', async () => {
    const user = userEvent.setup();
    mockApi();
    const { onClose } = renderDrawer();

    await fillValidForm(user);
    await user.keyboard('{Enter}');

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });

  it('says the email is already registered and keeps the values', async () => {
    const user = userEvent.setup();
    mockApi(
      () =>
        new Response(JSON.stringify({ message: 'Email already registered' }), {
          status: 409,
        }),
    );
    const { onClose, onCreated, invalidate } = renderDrawer();

    await fillValidForm(user);
    await user.click(submitButton());

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Email already registered',
    );
    expect(screen.getByLabelText('Email*')).toHaveValue('anna@example.com');
    expect(onClose).not.toHaveBeenCalled();
    expect(onCreated).not.toHaveBeenCalled();
    expect(invalidate).not.toHaveBeenCalled();
  });

  it('shows a generic error and allows a retry on a server error', async () => {
    const user = userEvent.setup();
    let attempts = 0;
    const fetchMock = mockApi(() =>
      ++attempts === 1 ? new Response(null, { status: 500 }) : created(),
    );
    const { onClose } = renderDrawer();

    await fillValidForm(user);
    await user.click(submitButton());

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'We couldn’t create the user. Please try again.',
    );
    expect(screen.getByLabelText('First name*')).toHaveValue('Anna');
    expect(submitButton()).toBeEnabled();

    await user.click(submitButton());

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('shows the same error when the network fails', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))),
    );
    const { onClose } = renderDrawer();

    await fillValidForm(user);
    await user.click(submitButton());

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'We couldn’t create the user',
    );
    expect(onClose).not.toHaveBeenCalled();
  });

  it('asks the user to wait when the rate limit is hit', async () => {
    const user = userEvent.setup();
    mockApi(() => new Response(null, { status: 429 }));
    renderDrawer();

    await fillValidForm(user);
    await user.click(submitButton());

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Too many attempts',
    );
  });

  it('disables the button and ignores a second submit while sending', async () => {
    const user = userEvent.setup();
    let release: (response: Response) => void = () => undefined;
    const pending = new Promise<Response>((resolve) => {
      release = resolve;
    });
    const fetchMock = vi.fn(() => pending);
    vi.stubGlobal('fetch', fetchMock);
    renderDrawer();

    await fillValidForm(user);
    await user.click(submitButton());

    const sending = await screen.findByRole('button', { name: 'Creating…' });
    expect(sending).toHaveAttribute('aria-disabled', 'true');
    await user.keyboard('{Enter}');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    release(created());
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: 'Creating…' }),
      ).not.toBeInTheDocument(),
    );
  });

  it('closes from Cancel without asking when nothing was typed', async () => {
    const user = userEvent.setup();
    const { onClose } = renderDrawer();

    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('asks before closing with typed text, and Discard closes without sending', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi();
    const { onClose } = renderDrawer();

    await fillValidForm(user);
    await user.click(screen.getByRole('button', { name: 'Close' }));

    expect(
      screen.getByRole('alertdialog', { name: 'Unsaved changes' }),
    ).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Discard' }));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
