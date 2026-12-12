import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { UserListItem } from '@/lib/users/usersApi';
import UserDetailDrawer from './UserDetailDrawer';

const user: UserListItem = {
  id: 'u1',
  first_name: 'Chiara',
  last_name: 'Rossi',
  email: 'chiara.rossi@email.com',
  role: 'admin',
  status: 'active',
};

// What the PUT answers with: the user without the email.
const userWithoutEmail = {
  id: user.id,
  first_name: user.first_name,
  last_name: user.last_name,
  role: user.role,
  status: user.status,
};

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

// Answers the GET of the detail with the user, and the PUT with what `update`
// returns.
const mockApi = (
  update: () => Response = () => jsonResponse({ user: userWithoutEmail }),
) => {
  const fetchMock = vi.fn((_url: string, init?: RequestInit) =>
    Promise.resolve(init?.method === 'PUT' ? update() : jsonResponse({ user })),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

const putCalls = (fetchMock: ReturnType<typeof mockApi>) =>
  fetchMock.mock.calls.filter(([, init]) => init?.method === 'PUT');

// The drawer holds back a navigation while there are changes to lose, which
// needs a data router.
const renderDrawer = ({
  selected = user,
  onClose = vi.fn(),
  onDelete = vi.fn(),
}: {
  selected?: UserListItem | null;
  onClose?: () => void;
  onDelete?: () => void;
} = {}) => {
  const queryClient = new QueryClient({
    // No wait between the attempts, so a retry does not slow the test down.
    defaultOptions: { queries: { retryDelay: 0 } },
  });
  const router = createMemoryRouter([
    {
      path: '/',
      element: (
        <UserDetailDrawer
          open
          selected={selected}
          onClose={onClose}
          onDelete={onDelete}
        />
      ),
    },
    { path: '/other', element: <p>Other page</p> },
  ]);
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { onClose, onDelete, invalidate, queryClient, router };
};

type User = ReturnType<typeof userEvent.setup>;

const startEdit = async (actor: User) => {
  await actor.click(await screen.findByRole('button', { name: 'Update' }));
};

const updateButton = () => screen.getByRole('button', { name: 'Update' });

const confirmModal = () =>
  screen.queryByRole('alertdialog', { name: 'Unsaved changes' });

const retype = async (actor: User, label: string, text: string) => {
  const input = screen.getByLabelText(label);
  await actor.clear(input);
  if (text) await actor.type(input, text);
};

// On screen twice on purpose: the box, hidden from assistive technology, and
// the live region that says it.
const findUpdatedMessage = () =>
  waitFor(() =>
    expect(screen.getAllByText('User updated successfully')).toHaveLength(2),
  );

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('UserDetailDrawer', () => {
  it('names the drawer and its edit form for tests and debugging', async () => {
    mockApi();
    const actor = userEvent.setup();
    renderDrawer();

    await startEdit(actor);

    expect(screen.getByTestId('user-detail-drawer')).toBeInTheDocument();
    expect(screen.getByTestId('user-edit-form')).toBeInTheDocument();
  });

  it('shows the name of the list while it loads', () => {
    mockApi();
    renderDrawer();

    expect(screen.getByRole('dialog', { name: 'Chiara Rossi' })).toBeVisible();
    // Said by the live region that is always there: the loader itself appears
    // already filled, and is hidden from screen readers.
    expect(screen.getAllByRole('status')[0]).toHaveTextContent('Loading user…');
    expect(
      screen.queryByRole('button', { name: 'Update' }),
    ).not.toBeInTheDocument();
  });

  it('keeps an accessible name for the dialog when the profile has no name', () => {
    mockApi();
    renderDrawer({ selected: { ...user, first_name: '', last_name: '' } });

    expect(screen.getByRole('dialog', { name: 'User' })).toBeInTheDocument();
  });

  it('shows the email, the role and the status', async () => {
    mockApi();
    renderDrawer();

    expect(await screen.findByText('Email')).toBeInTheDocument();
    expect(screen.getByText('Email').nextElementSibling).toHaveTextContent(
      'chiara.rossi@email.com',
    );
    expect(screen.getByText('Role').nextElementSibling).toHaveTextContent(
      'Admin',
    );
    expect(screen.getByText('Status').nextElementSibling).toHaveTextContent(
      'Active',
    );
  });

  it('puts the details in a region that the keyboard can reach and scroll', async () => {
    mockApi();
    renderDrawer();

    const region = await screen.findByRole('region', { name: 'User details' });

    expect(region).toHaveAttribute('tabindex', '0');
  });

  it('gives the content a name, the one of the title, for the focus that lands on it', async () => {
    mockApi();
    renderDrawer();

    const content = await screen.findByRole('group', {
      name: 'Chiara Rossi',
    });

    expect(content).toHaveAttribute('tabindex', '-1');
  });

  it('shows Update and Delete for a user, and asks to delete it', async () => {
    const regular: UserListItem = { ...user, role: 'user' };
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(jsonResponse({ user: regular }))),
    );
    const { onDelete } = renderDrawer({ selected: regular });

    expect(await screen.findByRole('button', { name: 'Update' })).toBeEnabled();
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));

    expect(onDelete).toHaveBeenCalledWith(regular);
  });

  it('has no Delete for an admin, who can only be blocked', async () => {
    mockApi();
    renderDrawer();

    await screen.findByRole('button', { name: 'Update' });

    expect(
      screen.queryByRole('button', { name: 'Delete' }),
    ).not.toBeInTheDocument();
  });

  it('shows a user that is not found, without a way to try again', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response(null, { status: 404 }))),
    );
    renderDrawer();

    expect(await screen.findByText('User not found')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Try again' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Update' }),
    ).not.toBeInTheDocument();
  });

  it('shows a server error and loads the user from Try again', async () => {
    let fail = true;
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          fail ? new Response(null, { status: 500 }) : jsonResponse({ user }),
        ),
      ),
    );
    const actor = userEvent.setup();
    renderDrawer();

    expect(
      await screen.findByText('We couldn’t load the user'),
    ).toBeInTheDocument();
    fail = false;
    await actor.click(screen.getByRole('button', { name: 'Try again' }));

    expect(
      await screen.findByRole('button', { name: 'Update' }),
    ).toBeInTheDocument();
  });

  it('asks for nothing without a user', () => {
    const fetchMock = mockApi();
    renderDrawer({ selected: null });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('calls onClose from the close button', async () => {
    mockApi();
    const actor = userEvent.setup();
    const { onClose } = renderDrawer();
    await screen.findByRole('button', { name: 'Update' });

    await actor.click(screen.getByRole('button', { name: 'Close' }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps the close button on phones, where it has no Cancel', () => {
    mockApi();
    renderDrawer();

    expect(screen.getByRole('button', { name: 'Close' }).className).toMatch(
      /closeOnMobile/,
    );
  });
});

describe('UserDetailDrawer: update', () => {
  it('opens the form with the names and the status, and no Delete', async () => {
    mockApi();
    const actor = userEvent.setup();
    renderDrawer();

    await startEdit(actor);

    expect(
      screen.getByRole('dialog', { name: 'Update User' }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('First name*')).toHaveValue('Chiara');
    expect(screen.getByLabelText('Last name*')).toHaveValue('Rossi');
    expect(screen.getByLabelText('Status*')).toHaveValue('active');
    expect(
      screen.queryByRole('button', { name: 'Delete' }),
    ).not.toBeInTheDocument();
  });

  it('shows the email and the role, but the admin cannot change them', async () => {
    mockApi();
    const actor = userEvent.setup();
    renderDrawer();

    await startEdit(actor);

    const email = screen.getByLabelText('Email');
    const role = screen.getByLabelText('Role');
    expect(email).toHaveValue('chiara.rossi@email.com');
    expect(email).toHaveAttribute('readonly');
    expect(role).toHaveValue('Admin');
    expect(role).toHaveAttribute('readonly');
  });

  it('says that the email and the role cannot be changed', async () => {
    mockApi();
    const actor = userEvent.setup();
    renderDrawer();

    await startEdit(actor);

    for (const label of ['Email', 'Role']) {
      expect(screen.getByLabelText(label)).toHaveAccessibleDescription(
        'This can’t be changed.',
      );
    }
    expect(
      screen.getByLabelText('First name*'),
    ).not.toHaveAccessibleDescription('This can’t be changed.');
  });

  it('puts the focus on the first name when the form opens', async () => {
    mockApi();
    const actor = userEvent.setup();
    renderDrawer();

    await startEdit(actor);

    expect(screen.getByLabelText('First name*')).toHaveFocus();
  });

  it('saves the changes, and goes back to the details of the updated user', async () => {
    const fetchMock = mockApi(() =>
      jsonResponse({
        user: {
          ...userWithoutEmail,
          first_name: 'Anna',
          last_name: 'Bianchi',
          status: 'blocked',
        },
      }),
    );
    const actor = userEvent.setup();
    const { invalidate, queryClient } = renderDrawer();
    await startEdit(actor);

    await retype(actor, 'First name*', 'Anna');
    await retype(actor, 'Last name*', 'Bianchi');
    await actor.selectOptions(screen.getByLabelText('Status*'), 'blocked');
    await actor.click(updateButton());

    await findUpdatedMessage();
    const [url, init] = putCalls(fetchMock)[0];
    expect(url).toBe('/api/users/u1');
    // Only what the API accepts: not the email, not the role.
    expect(JSON.parse(String(init?.body))).toEqual({
      first_name: 'Anna',
      last_name: 'Bianchi',
      status: 'blocked',
    });
    expect(
      screen.getByRole('dialog', { name: 'Anna Bianchi' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Status').nextElementSibling).toHaveTextContent(
      'Blocked',
    );
    // The PUT does not answer with the email: the one it had is kept.
    expect(screen.getByText('Email').nextElementSibling).toHaveTextContent(
      'chiara.rossi@email.com',
    );
    expect(queryClient.getQueryData(['users', 'detail', 'u1'])).toMatchObject({
      first_name: 'Anna',
      email: 'chiara.rossi@email.com',
    });
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: ['users', 'list'],
    });
  });

  it('puts the focus on Update after saving', async () => {
    mockApi();
    const actor = userEvent.setup();
    renderDrawer();
    await startEdit(actor);
    await retype(actor, 'First name*', 'Anna');

    await actor.click(updateButton());

    await findUpdatedMessage();
    await waitFor(() => expect(updateButton()).toHaveFocus());
  });

  it('shows the success message once, and not again in the next edit', async () => {
    mockApi();
    const actor = userEvent.setup();
    renderDrawer();
    await startEdit(actor);
    await retype(actor, 'First name*', 'Anna');
    await actor.click(updateButton());
    await findUpdatedMessage();

    await startEdit(actor);

    expect(screen.queryByText('User updated successfully')).toBeNull();
  });

  it('asks for the names and blocks saving while one is empty', async () => {
    const fetchMock = mockApi();
    const actor = userEvent.setup();
    renderDrawer();
    await startEdit(actor);

    await retype(actor, 'First name*', '');
    await actor.tab();

    expect(screen.getByText('Please fix the errors')).toBeInTheDocument();
    await actor.click(updateButton());
    expect(putCalls(fetchMock)).toHaveLength(0);
  });

  it('does not accept a name of only spaces', async () => {
    const fetchMock = mockApi();
    const actor = userEvent.setup();
    renderDrawer();
    await startEdit(actor);

    await retype(actor, 'Last name*', '   ');
    await actor.click(updateButton());

    expect(putCalls(fetchMock)).toHaveLength(0);
    expect(screen.getByText('Please fix the errors')).toBeInTheDocument();
  });

  it('shows a server error, keeping the form and what was typed', async () => {
    mockApi(() => new Response(null, { status: 500 }));
    const actor = userEvent.setup();
    renderDrawer();
    await startEdit(actor);
    await retype(actor, 'First name*', 'Anna');

    await actor.click(updateButton());

    expect(await screen.findByText('Server Error')).toBeInTheDocument();
    expect(
      screen.getByText('We couldn’t update the user. Please try again.'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('First name*')).toHaveValue('Anna');
  });

  it('can be saved again after an error', async () => {
    let fail = true;
    mockApi(() =>
      fail
        ? new Response(null, { status: 500 })
        : jsonResponse({ user: { ...userWithoutEmail, first_name: 'Anna' } }),
    );
    const actor = userEvent.setup();
    renderDrawer();
    await startEdit(actor);
    await retype(actor, 'First name*', 'Anna');
    await actor.click(updateButton());
    await screen.findByText('Server Error');

    fail = false;
    await actor.click(updateButton());

    await findUpdatedMessage();
  });

  it('shows the rate limit', async () => {
    mockApi(() => new Response(null, { status: 429 }));
    const actor = userEvent.setup();
    renderDrawer();
    await startEdit(actor);
    await retype(actor, 'First name*', 'Anna');

    await actor.click(updateButton());

    expect(await screen.findByText('Too many attempts')).toBeInTheDocument();
  });

  it('tells the admin that they cannot block their own account', async () => {
    mockApi(() =>
      jsonResponse({ message: 'You cannot block your own account' }, 403),
    );
    const actor = userEvent.setup();
    const { onClose } = renderDrawer();
    await startEdit(actor);
    await actor.selectOptions(screen.getByLabelText('Status*'), 'blocked');

    await actor.click(updateButton());

    expect(await screen.findByText('Action not allowed')).toBeInTheDocument();
    expect(
      screen.getByText('You cannot block your own account.'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Status*')).toHaveValue('blocked');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('says that the user is gone, and asks for the list and the detail again', async () => {
    mockApi(() => new Response(null, { status: 404 }));
    const actor = userEvent.setup();
    const { invalidate } = renderDrawer();
    await startEdit(actor);
    await retype(actor, 'First name*', 'Anna');

    await actor.click(updateButton());

    expect(await screen.findByText('User not found')).toBeInTheDocument();
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['users', 'list'] });
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: ['users', 'detail', 'u1'],
    });
  });

  it('cannot be cancelled while it is saving, and keeps the focus on Update', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string, init?: RequestInit) =>
        init?.method === 'PUT'
          ? new Promise<Response>(() => undefined)
          : Promise.resolve(jsonResponse({ user })),
      ),
    );
    const actor = userEvent.setup();
    renderDrawer();
    await startEdit(actor);
    await retype(actor, 'First name*', 'Anna');

    await actor.click(updateButton());

    const updating = screen.getByRole('button', { name: 'Updating…' });
    expect(updating).toHaveAttribute('aria-disabled', 'true');
    expect(updating).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('does not close on a click outside, in the details or in the form', async () => {
    mockApi();
    const actor = userEvent.setup();
    const { onClose } = renderDrawer();
    await startEdit(actor);
    await retype(actor, 'First name*', 'Anna');

    fireEvent.click(screen.getByRole('dialog', { name: 'Update User' }));

    expect(onClose).not.toHaveBeenCalled();
    expect(confirmModal()).toBeNull();
    expect(screen.getByLabelText('First name*')).toHaveValue('Anna');
  });

  it('keeps the form when the user fails to load again while editing', async () => {
    let fail = false;
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          fail ? new Response(null, { status: 500 }) : jsonResponse({ user }),
        ),
      ),
    );
    const actor = userEvent.setup();
    const { queryClient, onClose } = renderDrawer();
    await startEdit(actor);
    await retype(actor, 'First name*', 'Anna');

    fail = true;
    await act(() =>
      queryClient.invalidateQueries({ queryKey: ['users', 'detail', 'u1'] }),
    );

    expect(screen.getByLabelText('First name*')).toHaveValue('Anna');
    expect(screen.queryByText('We couldn’t load the user')).toBeNull();

    // What was typed is still protected.
    await actor.click(screen.getByRole('button', { name: 'Close' }));
    expect(confirmModal()).not.toBeNull();
    expect(onClose).not.toHaveBeenCalled();
  });

  describe('leaving with changes', () => {
    it('goes back to the details on Cancel when nothing changed', async () => {
      mockApi();
      const actor = userEvent.setup();
      renderDrawer();
      await startEdit(actor);

      await actor.click(screen.getByRole('button', { name: 'Cancel' }));

      expect(confirmModal()).toBeNull();
      expect(
        screen.getByRole('dialog', { name: 'Chiara Rossi' }),
      ).toBeInTheDocument();
    });

    it('does not count the spaces around a value as a change', async () => {
      mockApi();
      const actor = userEvent.setup();
      renderDrawer();
      await startEdit(actor);

      await actor.type(screen.getByLabelText('First name*'), '  ');
      await actor.click(screen.getByRole('button', { name: 'Cancel' }));

      expect(confirmModal()).toBeNull();
    });

    it('asks first on Cancel when something changed', async () => {
      mockApi();
      const actor = userEvent.setup();
      renderDrawer();
      await startEdit(actor);
      await retype(actor, 'First name*', 'Anna');

      await actor.click(screen.getByRole('button', { name: 'Cancel' }));

      expect(confirmModal()).not.toBeNull();
    });

    it('asks first when only the status changed', async () => {
      mockApi();
      const actor = userEvent.setup();
      renderDrawer();
      await startEdit(actor);
      await actor.selectOptions(screen.getByLabelText('Status*'), 'blocked');

      await actor.click(screen.getByRole('button', { name: 'Cancel' }));

      expect(confirmModal()).not.toBeNull();
    });

    it('goes on editing from Continue editing', async () => {
      mockApi();
      const actor = userEvent.setup();
      renderDrawer();
      await startEdit(actor);
      await retype(actor, 'First name*', 'Anna');
      await actor.click(screen.getByRole('button', { name: 'Cancel' }));

      await actor.click(
        screen.getByRole('button', { name: 'Continue editing' }),
      );

      expect(confirmModal()).toBeNull();
      expect(screen.getByLabelText('First name*')).toHaveValue('Anna');
    });

    it('throws the changes away from Discard, and shows the user as it was', async () => {
      mockApi();
      const actor = userEvent.setup();
      renderDrawer();
      await startEdit(actor);
      await retype(actor, 'First name*', 'Anna');
      await actor.click(screen.getByRole('button', { name: 'Cancel' }));

      await actor.click(screen.getByRole('button', { name: 'Discard' }));

      expect(
        screen.getByRole('dialog', { name: 'Chiara Rossi' }),
      ).toBeInTheDocument();
      await startEdit(actor);
      expect(screen.getByLabelText('First name*')).toHaveValue('Chiara');
    });

    it('closes the drawer from the X when nothing changed', async () => {
      mockApi();
      const actor = userEvent.setup();
      const { onClose } = renderDrawer();
      await startEdit(actor);

      await actor.click(screen.getByRole('button', { name: 'Close' }));

      expect(onClose).toHaveBeenCalledTimes(1);
      expect(confirmModal()).toBeNull();
    });

    it('asks first on the X when something changed, and closes on Discard', async () => {
      mockApi();
      const actor = userEvent.setup();
      const { onClose } = renderDrawer();
      await startEdit(actor);
      await retype(actor, 'First name*', 'Anna');

      await actor.click(screen.getByRole('button', { name: 'Close' }));
      expect(confirmModal()).not.toBeNull();
      expect(onClose).not.toHaveBeenCalled();

      await actor.click(screen.getByRole('button', { name: 'Discard' }));
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('asks first on Esc, without closing the drawer', async () => {
      mockApi();
      const actor = userEvent.setup();
      const { onClose } = renderDrawer();
      await startEdit(actor);
      await retype(actor, 'First name*', 'Anna');

      fireEvent(
        screen.getByRole('dialog', { name: 'Update User' }),
        new Event('cancel', { cancelable: true }),
      );

      expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
      expect(onClose).not.toHaveBeenCalled();
    });

    it('closes the drawer on Esc when there are no changes to lose', async () => {
      mockApi();
      const { onClose } = renderDrawer();

      await screen.findByRole('button', { name: 'Update' });
      fireEvent(
        screen.getByRole('dialog', { name: 'Chiara Rossi' }),
        new Event('cancel', { cancelable: true }),
      );

      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('holds a navigation until the admin answers', async () => {
      mockApi();
      const actor = userEvent.setup();
      const { router } = renderDrawer();
      await startEdit(actor);
      await retype(actor, 'First name*', 'Anna');

      await act(() => router.navigate('/other'));
      expect(confirmModal()).not.toBeNull();
      expect(screen.queryByText('Other page')).toBeNull();

      await actor.click(
        screen.getByRole('button', { name: 'Continue editing' }),
      );
      expect(router.state.location.pathname).toBe('/');

      await act(() => router.navigate('/other'));
      await actor.click(screen.getByRole('button', { name: 'Discard' }));
      expect(await screen.findByText('Other page')).toBeInTheDocument();
    });

    it('lets a navigation through when nothing changed', async () => {
      mockApi();
      const actor = userEvent.setup();
      const { router } = renderDrawer();
      await startEdit(actor);

      await act(() => router.navigate('/other'));

      expect(await screen.findByText('Other page')).toBeInTheDocument();
    });

    it('warns before a reload only while there are changes', async () => {
      mockApi();
      const actor = userEvent.setup();
      renderDrawer();
      await startEdit(actor);

      const cleanEvent = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(cleanEvent);
      expect(cleanEvent.defaultPrevented).toBe(false);

      await retype(actor, 'First name*', 'Anna');
      const dirtyEvent = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(dirtyEvent);
      expect(dirtyEvent.defaultPrevented).toBe(true);
    });
  });
});
