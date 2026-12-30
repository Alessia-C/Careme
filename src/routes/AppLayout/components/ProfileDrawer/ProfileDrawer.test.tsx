import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import useAuthStore from '../../../../stores/authStore';
import { SAME_PASSWORD_MESSAGE } from '../../../../../shared/validation';
import { FEEDBACK_AUTO_CLOSE_MS } from '../../../../lib/feedbackMessages';
import ProfileDrawer from './ProfileDrawer';

const accountBody = {
  account: { first_name: 'Jane', last_name: 'Doe', email: 'jane@example.com' },
};

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

// Answers by method and path, so a test says what the API does and not in
// which order the drawer asks.
type Handlers = Record<string, () => Response>;

const mockApi = (handlers: Handlers) => {
  const fetchMock = vi.fn((path: string, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${path}`;
    const handler = handlers[key];
    return Promise.resolve(
      handler ? handler() : new Response(null, { status: 500 }),
    );
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

const loaded: Handlers = {
  'GET /api/account': () => jsonResponse(accountBody),
};

// The drawer holds back a navigation while there are changes to lose, which
// needs a data router.
const renderDrawer = (onClose = vi.fn()) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retryDelay: 0 } },
  });
  const router = createMemoryRouter([
    {
      path: '/',
      element: <ProfileDrawer open onClose={onClose} />,
    },
    { path: '/other', element: <p>Other page</p> },
  ]);
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { onClose, queryClient, router };
};

const openLoadedDrawer = async (onClose = vi.fn()) => {
  const rendered = renderDrawer(onClose);
  await screen.findByText('jane@example.com');
  return rendered;
};

const button = (name: string) => screen.getByRole('button', { name });

// A confirmation is on screen twice on purpose: in a box, which is hidden from
// assistive technology, and in the live region that says it.
const findConfirmation = async (message: string) => {
  await waitFor(() =>
    expect(screen.getByRole('status')).toHaveTextContent(message),
  );
  expect(screen.getAllByText(message)).toHaveLength(2);
};

const confirmationCount = (message: string) =>
  screen.queryAllByText(message).length;

beforeEach(() => {
  vi.stubGlobal(
    'BroadcastChannel',
    class {
      postMessage = vi.fn();
      close = vi.fn();
    },
  );
  useAuthStore.getState().setSession(
    {
      id: 'u1',
      email: 'jane@example.com',
      firstName: 'Jane',
      lastName: 'Doe',
    },
    'user',
    1790000000,
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  useAuthStore.setState({ user: null, role: null, expiresAt: null });
});

describe('ProfileDrawer - loading', () => {
  it('shows a loading state, then the profile', async () => {
    mockApi(loaded);
    renderDrawer();

    expect(screen.getByText('Loading profile…')).toBeInTheDocument();
    expect(await screen.findByText('jane@example.com')).toBeInTheDocument();
    expect(screen.queryByText('Loading profile…')).not.toBeInTheDocument();
    expect(screen.getByTestId('profile-drawer')).toBeInTheDocument();
  });

  it('shows the error state when the profile cannot be loaded', async () => {
    mockApi({ 'GET /api/account': () => new Response(null, { status: 500 }) });
    renderDrawer();

    expect(await screen.findByText('Something went wrong')).toBeInTheDocument();
    expect(
      screen.getByText(
        'We couldn’t load your profile data. Please try again later.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Update' }),
    ).not.toBeInTheDocument();
  });
});

describe('ProfileDrawer - view mode', () => {
  it('shows the three sections, the names, the email and a masked password', async () => {
    mockApi(loaded);
    await openLoadedDrawer();

    for (const name of ['Personal Information', 'Security']) {
      expect(screen.getByRole('heading', { name })).toBeInTheDocument();
    }
    expect(
      screen.getByRole('region', { name: 'Danger zone' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Jane')).toBeInTheDocument();
    expect(screen.getByText('Doe')).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: 'Not shown for security' }),
    ).toBeInTheDocument();
    expect(button('Update')).toBeEnabled();
    expect(button('Change Password')).toBeEnabled();
  });

  it('has a Legal section with the privacy policy button', async () => {
    mockApi(loaded);
    await openLoadedDrawer();

    expect(
      within(screen.getByRole('region', { name: 'Legal' })).getByRole(
        'button',
        { name: 'Privacy Policy' },
      ),
    ).toBeInTheDocument();
  });

  it('gives the danger zone a heading like the other sections', async () => {
    mockApi(loaded);
    await openLoadedDrawer();

    expect(
      screen.getByRole('heading', { level: 3, name: 'Danger zone' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('region', { name: 'Danger zone' }),
    ).toBeInTheDocument();
  });

  it('always shows the warning of the danger zone', async () => {
    mockApi(loaded);
    await openLoadedDrawer();

    // The confirmation repeats part of it, so the search stays in the section.
    const dangerZone = screen.getByRole('region', { name: 'Danger zone' });
    expect(
      within(dangerZone).getByText(
        /This action is permanent and cannot be undone/,
      ),
    ).toBeVisible();
    expect(button('Delete Account')).toBeEnabled();
  });

  it('marks Delete Account aria-disabled for an admin', async () => {
    useAuthStore.setState({ role: 'admin' });
    mockApi(loaded);
    await openLoadedDrawer();

    expect(button('Delete Account')).toHaveAttribute('aria-disabled', 'true');
  });

  it('closes without asking when nothing changed', async () => {
    mockApi(loaded);
    const { onClose } = await openLoadedDrawer();

    await userEvent.click(screen.getByRole('button', { name: /close/i }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('ProfileDrawer - delete account', () => {
  const confirmation = () =>
    screen.queryByRole('alertdialog', { name: 'Delete account' });

  it('asks for a confirmation before deleting', async () => {
    const fetchMock = mockApi(loaded);
    await openLoadedDrawer();
    expect(confirmation()).toBeNull();

    await userEvent.click(button('Delete Account'));

    expect(confirmation()).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('closes the confirmation on Cancel, with no request and no change', async () => {
    const fetchMock = mockApi(loaded);
    const { onClose } = await openLoadedDrawer();
    await userEvent.click(button('Delete Account'));

    await userEvent.click(button('Cancel'));

    expect(confirmation()).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(useAuthStore.getState().user).not.toBeNull();
  });

  it('says why an admin cannot delete the account', async () => {
    useAuthStore.setState({ role: 'admin' });
    mockApi(loaded);
    await openLoadedDrawer();

    expect(
      screen.getByText('Admin accounts cannot be self-deleted.'),
    ).toBeVisible();
  });
});

describe('ProfileDrawer - password', () => {
  it('names the password form for tests and debugging', async () => {
    mockApi(loaded);
    await openLoadedDrawer();

    await userEvent.click(button('Change Password'));

    expect(screen.getByTestId('password-form')).toBeInTheDocument();
  });
});

describe('ProfileDrawer - personal information', () => {
  it('opens the form with the names and a disabled email', async () => {
    mockApi(loaded);
    await openLoadedDrawer();

    await userEvent.click(button('Update'));

    expect(screen.getByLabelText('First Name*')).toHaveValue('Jane');
    expect(screen.getByLabelText('Last Name*')).toHaveValue('Doe');
    expect(screen.getByLabelText('Email')).toBeDisabled();
    expect(screen.getByLabelText('First Name*')).toHaveFocus();
    expect(screen.getByTestId('personal-info-form')).toBeInTheDocument();
  });

  it('disables the password and the delete buttons while it is open', async () => {
    mockApi(loaded);
    await openLoadedDrawer();

    await userEvent.click(button('Update'));

    expect(button('Change Password')).toHaveAttribute('aria-disabled', 'true');
    expect(button('Delete Account')).toHaveAttribute('aria-disabled', 'true');
  });

  it('says why Change Password does nothing while the profile is being edited', async () => {
    mockApi(loaded);
    await openLoadedDrawer();
    await userEvent.click(button('Update'));

    const change = button('Change Password');

    // Reachable with the keyboard (not `disabled`), with its reason attached.
    expect(change).toBeEnabled();
    expect(change).toHaveAccessibleDescription(
      'Save or cancel your profile changes to change your password.',
    );
    await userEvent.click(change);
    expect(
      screen.queryByLabelText('Current Password*'),
    ).not.toBeInTheDocument();
  });

  it('takes the reason away when the profile form is closed', async () => {
    mockApi(loaded);
    await openLoadedDrawer();
    await userEvent.click(button('Update'));
    await userEvent.click(button('Cancel'));

    const change = button('Change Password');

    expect(change).not.toHaveAttribute('aria-disabled');
    expect(change).not.toHaveAccessibleDescription();
  });

  it('disables Save Changes and shows the error of an empty name', async () => {
    mockApi(loaded);
    await openLoadedDrawer();
    await userEvent.click(button('Update'));

    const firstName = screen.getByLabelText('First Name*');
    await userEvent.clear(firstName);
    await userEvent.tab();

    expect(button('Save Changes')).toHaveAttribute('aria-disabled', 'true');
    expect(
      screen.getByText(/First name is required \(max 50 characters\)/),
    ).toBeInTheDocument();
  });

  it('cancels without asking when nothing was changed, and returns the focus', async () => {
    mockApi(loaded);
    await openLoadedDrawer();
    await userEvent.click(button('Update'));

    await userEvent.click(button('Cancel'));

    expect(screen.queryByLabelText('First Name*')).not.toBeInTheDocument();
    expect(button('Update')).toHaveFocus();
    expect(button('Change Password')).toBeEnabled();
  });

  it('asks before discarding changes, and keeps them on Continue editing', async () => {
    mockApi(loaded);
    await openLoadedDrawer();
    await userEvent.click(button('Update'));
    await userEvent.type(screen.getByLabelText('First Name*'), 't');

    await userEvent.click(button('Cancel'));

    expect(
      await screen.findByRole('alertdialog', { name: 'Unsaved changes' }),
    ).toBeInTheDocument();
    await userEvent.click(button('Continue editing'));
    expect(screen.getByLabelText('First Name*')).toHaveValue('Janet');
  });

  it('discards the changes on Discard', async () => {
    mockApi(loaded);
    await openLoadedDrawer();
    await userEvent.click(button('Update'));
    await userEvent.type(screen.getByLabelText('First Name*'), 't');
    await userEvent.click(button('Cancel'));

    await userEvent.click(
      await screen.findByRole('button', { name: 'Discard' }),
    );

    expect(screen.queryByLabelText('First Name*')).not.toBeInTheDocument();
    expect(screen.getByText('Jane')).toBeInTheDocument();
  });

  it('asks before closing the drawer with changes', async () => {
    mockApi(loaded);
    const { onClose } = await openLoadedDrawer();
    await userEvent.click(button('Update'));
    await userEvent.type(screen.getByLabelText('First Name*'), 't');

    await userEvent.click(screen.getByRole('button', { name: /close/i }));

    expect(onClose).not.toHaveBeenCalled();
    await userEvent.click(
      await screen.findByRole('button', { name: 'Discard' }),
    );
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('holds back a navigation while there are changes', async () => {
    mockApi(loaded);
    const { router } = await openLoadedDrawer();
    await userEvent.click(button('Update'));
    await userEvent.type(screen.getByLabelText('First Name*'), 't');

    await router.navigate('/other');

    expect(router.state.location.pathname).toBe('/');
    expect(
      await screen.findByRole('alertdialog', { name: 'Unsaved changes' }),
    ).toBeInTheDocument();
  });

  it('saves the names, shows a success message and updates the session', async () => {
    const fetchMock = mockApi({
      ...loaded,
      'PUT /api/account': () =>
        jsonResponse({
          account: {
            first_name: 'Janet',
            last_name: 'Doe',
            email: 'jane@example.com',
          },
        }),
    });
    const { onClose } = await openLoadedDrawer();
    await userEvent.click(button('Update'));
    await userEvent.type(screen.getByLabelText('First Name*'), 't');

    await userEvent.click(button('Save Changes'));

    await findConfirmation('Profile updated successfully');
    expect(screen.getByText('Janet')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith('/api/account', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ first_name: 'Janet', last_name: 'Doe' }),
    });
    expect(useAuthStore.getState().user?.firstName).toBe('Janet');
    expect(button('Update')).toHaveFocus();
    // Saved: leaving does not ask.
    await userEvent.click(screen.getByRole('button', { name: /close/i }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps the form and the values when the save fails', async () => {
    mockApi({
      ...loaded,
      'PUT /api/account': () => new Response(null, { status: 500 }),
    });
    await openLoadedDrawer();
    await userEvent.click(button('Update'));
    await userEvent.type(screen.getByLabelText('First Name*'), 't');

    await userEvent.click(button('Save Changes'));

    expect(await screen.findByText('Server Error')).toBeInTheDocument();
    expect(screen.getByLabelText('First Name*')).toHaveValue('Janet');
    expect(useAuthStore.getState().user?.firstName).toBe('Jane');
  });

  it('tells the user to wait when the API is rate limited', async () => {
    mockApi({
      ...loaded,
      'PUT /api/account': () => new Response(null, { status: 429 }),
    });
    await openLoadedDrawer();
    await userEvent.click(button('Update'));
    await userEvent.type(screen.getByLabelText('First Name*'), 't');

    await userEvent.click(button('Save Changes'));

    expect(await screen.findByText('Too many attempts')).toBeInTheDocument();
  });
});

describe('ProfileDrawer - security', () => {
  const fillPasswords = async (
    current = 'OldPass1!',
    next = 'NewPass1!',
    confirm = 'NewPass1!',
  ) => {
    await userEvent.type(screen.getByLabelText('Current Password*'), current);
    await userEvent.type(screen.getByLabelText('New Password*'), next);
    await userEvent.type(screen.getByLabelText('Confirm Password*'), confirm);
  };

  it('opens the three password fields and disables the other actions', async () => {
    mockApi(loaded);
    await openLoadedDrawer();

    await userEvent.click(button('Change Password'));

    expect(screen.getByLabelText('Current Password*')).toHaveFocus();
    expect(screen.getByLabelText('New Password*')).toBeInTheDocument();
    expect(screen.getByLabelText('Confirm Password*')).toBeInTheDocument();
    expect(button('Update')).toHaveAttribute('aria-disabled', 'true');
    expect(button('Delete Account')).toHaveAttribute('aria-disabled', 'true');
  });

  it('says why Update does nothing while the password is being changed', async () => {
    mockApi(loaded);
    await openLoadedDrawer();
    await userEvent.click(button('Change Password'));

    const update = button('Update');

    expect(update).toBeEnabled();
    expect(update).toHaveAccessibleDescription(
      'Finish or cancel the password change to edit your profile.',
    );
    await userEvent.click(update);
    expect(screen.queryByLabelText('First Name*')).not.toBeInTheDocument();
  });

  it('names each show/hide button after its field', async () => {
    mockApi(loaded);
    await openLoadedDrawer();

    await userEvent.click(button('Change Password'));

    for (const name of [
      'Show current password',
      'Show new password',
      'Show confirm password',
    ]) {
      expect(button(name)).toBeInTheDocument();
    }
  });

  it('shows the live checklist of the policy on the new password', async () => {
    mockApi(loaded);
    await openLoadedDrawer();
    await userEvent.click(button('Change Password'));

    await userEvent.click(screen.getByLabelText('New Password*'));

    const list = screen.getByRole('list');
    expect(within(list).getByText('1 uppercase letter')).not.toHaveAttribute(
      'data-met',
    );
    await userEvent.type(screen.getByLabelText('New Password*'), 'A');
    expect(within(list).getByText('1 uppercase letter')).toHaveAttribute(
      'data-met',
    );
  });

  it('keeps Save Changes disabled until the policy and the confirmation are met', async () => {
    mockApi(loaded);
    await openLoadedDrawer();
    await userEvent.click(button('Change Password'));

    await fillPasswords('OldPass1!', 'NewPass1!', 'Different1!');
    expect(button('Save Changes')).toHaveAttribute('aria-disabled', 'true');

    await userEvent.clear(screen.getByLabelText('Confirm Password*'));
    await userEvent.type(
      screen.getByLabelText('Confirm Password*'),
      'NewPass1!',
    );
    expect(button('Save Changes')).toBeEnabled();
  });

  it('shows an inline error and keeps Save Changes disabled when the new password is the current one', async () => {
    const fetchMock = mockApi(loaded);
    await openLoadedDrawer();
    await userEvent.click(button('Change Password'));

    await fillPasswords('SamePass1!', 'SamePass1!', 'SamePass1!');
    await userEvent.tab();

    expect(screen.getByLabelText('New Password*')).toHaveAccessibleDescription(
      SAME_PASSWORD_MESSAGE,
    );
    expect(screen.getByLabelText('New Password*')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(button('Save Changes')).toHaveAttribute('aria-disabled', 'true');
    // No box above the buttons: the error is on the field.
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith(
      '/api/account/password',
      expect.anything(),
    );
  });

  it('removes the error and enables Save Changes when the passwords differ again', async () => {
    mockApi(loaded);
    await openLoadedDrawer();
    await userEvent.click(button('Change Password'));
    await fillPasswords('SamePass1!', 'SamePass1!', 'SamePass1!');
    await userEvent.tab();

    const current = screen.getByLabelText('Current Password*');
    await userEvent.clear(current);
    await userEvent.type(current, 'OldPass1!');

    expect(screen.queryByText(SAME_PASSWORD_MESSAGE)).not.toBeInTheDocument();
    expect(button('Save Changes')).toBeEnabled();
  });

  it('asks before leaving with something typed', async () => {
    mockApi(loaded);
    await openLoadedDrawer();
    await userEvent.click(button('Change Password'));
    await userEvent.type(screen.getByLabelText('Current Password*'), 'x');

    await userEvent.click(button('Cancel'));

    expect(
      await screen.findByRole('alertdialog', { name: 'Unsaved changes' }),
    ).toBeInTheDocument();
  });

  it('does not keep the typed passwords when the drawer is closed with Discard', async () => {
    mockApi(loaded);
    const { onClose } = await openLoadedDrawer();
    await userEvent.click(button('Change Password'));
    await userEvent.type(
      screen.getByLabelText('Current Password*'),
      'OldPass1!',
    );
    await userEvent.type(screen.getByLabelText('New Password*'), 'NewPass1!');

    await userEvent.click(screen.getByRole('button', { name: /close/i }));
    await userEvent.click(
      await screen.findByRole('button', { name: 'Discard' }),
    );

    expect(onClose).toHaveBeenCalledTimes(1);
    // The fields are gone from the page, not just hidden with the drawer...
    expect(
      screen.queryByLabelText('Current Password*'),
    ).not.toBeInTheDocument();
    // ...and what was typed is gone too: the next time they are empty.
    await userEvent.click(button('Change Password'));
    expect(screen.getByLabelText('Current Password*')).toHaveValue('');
    expect(screen.getByLabelText('New Password*')).toHaveValue('');
  });

  it('does not keep the typed passwords when the user leaves the page with Discard', async () => {
    mockApi(loaded);
    const { onClose, router } = await openLoadedDrawer();
    await userEvent.click(button('Change Password'));
    await userEvent.type(
      screen.getByLabelText('Current Password*'),
      'OldPass1!',
    );

    await router.navigate('/other');
    await userEvent.click(
      await screen.findByRole('button', { name: 'Discard' }),
    );

    await waitFor(() => expect(router.state.location.pathname).toBe('/other'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes without asking, and empties the form, when nothing was typed', async () => {
    mockApi(loaded);
    const { onClose } = await openLoadedDrawer();
    await userEvent.click(button('Change Password'));

    await userEvent.click(screen.getByRole('button', { name: /close/i }));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(
      screen.queryByLabelText('Current Password*'),
    ).not.toBeInTheDocument();
  });

  it('changes the password, empties the form and moves the session', async () => {
    const fetchMock = mockApi({
      ...loaded,
      'POST /api/account/password': () =>
        jsonResponse({ message: 'Password updated', expires_at: 1790003600 }),
    });
    await openLoadedDrawer();
    await userEvent.click(button('Change Password'));
    await fillPasswords();

    await userEvent.click(button('Save Changes'));

    await findConfirmation('Password updated successfully');
    expect(screen.queryByLabelText('New Password*')).not.toBeInTheDocument();
    expect(useAuthStore.getState().expiresAt).toBe(1790003600);
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/account/password',
      expect.objectContaining({
        body: JSON.stringify({
          current_password: 'OldPass1!',
          new_password: 'NewPass1!',
          confirm_password: 'NewPass1!',
        }),
      }),
    );
    expect(button('Change Password')).toHaveFocus();
    expect(button('Update')).toBeEnabled();
  });

  it('shows a wrong current password on its field and keeps the input', async () => {
    mockApi({
      ...loaded,
      'POST /api/account/password': () =>
        jsonResponse({ message: 'Current password is incorrect' }, 400),
    });
    await openLoadedDrawer();
    await userEvent.click(button('Change Password'));
    await fillPasswords();

    await userEvent.click(button('Save Changes'));

    await waitFor(() =>
      expect(
        screen.getByLabelText('Current Password*'),
      ).toHaveAccessibleDescription('Current password is incorrect'),
    );
    expect(screen.getByLabelText('Current Password*')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(screen.getByLabelText('New Password*')).toHaveValue('NewPass1!');
    expect(useAuthStore.getState().expiresAt).toBe(1790000000);
  });

  it('says the wrong current password to screen readers, until the form is left', async () => {
    mockApi({
      ...loaded,
      'POST /api/account/password': () =>
        jsonResponse({ message: 'Current password is incorrect' }, 400),
    });
    await openLoadedDrawer();
    await userEvent.click(button('Change Password'));
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    await fillPasswords();

    await userEvent.click(button('Save Changes'));

    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(
        'Current password is incorrect',
      ),
    );
    await userEvent.click(button('Cancel'));
    await userEvent.click(
      await screen.findByRole('button', { name: 'Discard' }),
    );
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('shows a server error without discarding the typed passwords', async () => {
    mockApi({
      ...loaded,
      'POST /api/account/password': () => new Response(null, { status: 500 }),
    });
    await openLoadedDrawer();
    await userEvent.click(button('Change Password'));
    await fillPasswords();

    await userEvent.click(button('Save Changes'));

    expect(await screen.findByText('Server Error')).toBeInTheDocument();
    expect(screen.getByLabelText('Confirm Password*')).toHaveValue('NewPass1!');
  });

  it('does not log the user out when the password change succeeds', async () => {
    mockApi({
      ...loaded,
      'POST /api/account/password': () =>
        jsonResponse({ message: 'Password updated', expires_at: 1790003600 }),
    });
    await openLoadedDrawer();
    await userEvent.click(button('Change Password'));
    await fillPasswords();

    await userEvent.click(button('Save Changes'));

    await waitFor(() =>
      expect(confirmationCount('Password updated successfully')).toBe(2),
    );
    expect(useAuthStore.getState().user).not.toBeNull();
  });
});

describe('ProfileDrawer - confirmations', () => {
  beforeEach(() => {
    // Real time keeps running, so the requests and the user events still
    // finish; the 8 seconds are moved by hand.
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const saveNewName = async () => {
    await openLoadedDrawer();
    await userEvent.click(button('Update'));
    await userEvent.type(screen.getByLabelText('First Name*'), 't');
    await userEvent.click(button('Save Changes'));
    await findConfirmation('Profile updated successfully');
  };

  const nameUpdated = {
    'PUT /api/account': () =>
      jsonResponse({
        account: {
          first_name: 'Janet',
          last_name: 'Doe',
          email: 'jane@example.com',
        },
      }),
  };

  it('hides "Profile updated successfully" after 8 seconds, not before', async () => {
    mockApi({ ...loaded, ...nameUpdated });
    await saveNewName();

    act(() => vi.advanceTimersByTime(FEEDBACK_AUTO_CLOSE_MS - 1000));
    expect(confirmationCount('Profile updated successfully')).toBe(2);

    act(() => vi.advanceTimersByTime(1000));
    expect(confirmationCount('Profile updated successfully')).toBe(0);
    // The new names stay.
    expect(screen.getByText('Janet')).toBeInTheDocument();
  });

  it('hides "Password updated successfully" after 8 seconds', async () => {
    mockApi({
      ...loaded,
      'POST /api/account/password': () =>
        jsonResponse({ message: 'Password updated', expires_at: 1790003600 }),
    });
    await openLoadedDrawer();
    await userEvent.click(button('Change Password'));
    await userEvent.type(
      screen.getByLabelText('Current Password*'),
      'OldPass1!',
    );
    await userEvent.type(screen.getByLabelText('New Password*'), 'NewPass1!');
    await userEvent.type(
      screen.getByLabelText('Confirm Password*'),
      'NewPass1!',
    );
    await userEvent.click(button('Save Changes'));
    await findConfirmation('Password updated successfully');

    act(() => vi.advanceTimersByTime(FEEDBACK_AUTO_CLOSE_MS));

    expect(confirmationCount('Password updated successfully')).toBe(0);
  });

  it('says the confirmation once: the box is hidden from assistive technology', async () => {
    mockApi({ ...loaded, ...nameUpdated });
    await saveNewName();

    // One live region says it, and the box that shows it is not read again.
    expect(screen.getAllByRole('status')).toHaveLength(1);
    const box = screen
      .getAllByText('Profile updated successfully')
      .find((element) => element.closest('[aria-hidden="true"]'));
    expect(box).toBeDefined();
  });

  it('empties the live region together with the box', async () => {
    mockApi({ ...loaded, ...nameUpdated });
    await saveNewName();

    act(() => vi.advanceTimersByTime(FEEDBACK_AUTO_CLOSE_MS));

    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('hides the message when the form is opened again', async () => {
    mockApi({ ...loaded, ...nameUpdated });
    await saveNewName();

    await userEvent.click(button('Update'));

    expect(confirmationCount('Profile updated successfully')).toBe(0);
  });

  it('does not hide an error by itself', async () => {
    mockApi({
      ...loaded,
      'PUT /api/account': () => new Response(null, { status: 500 }),
    });
    await openLoadedDrawer();
    await userEvent.click(button('Update'));
    await userEvent.type(screen.getByLabelText('First Name*'), 't');
    await userEvent.click(button('Save Changes'));
    await screen.findByText('Server Error');

    act(() => vi.advanceTimersByTime(FEEDBACK_AUTO_CLOSE_MS * 2));

    expect(screen.getByText('Server Error')).toBeInTheDocument();
  });
});
