import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { QueryCache } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  handleUnauthorized,
  setUnauthorizedHandler,
} from '@/lib/api/unauthorized';
import { FEEDBACK_AUTO_CLOSE_MS } from '@/lib/feedbackMessages';
import AdminHomePage from './AdminHomePage';

const makeUsers = (count: number, start = 0) =>
  Array.from({ length: count }, (_, index) => ({
    id: `u${start + index}`,
    first_name: `Name${start + index}`,
    last_name: 'Rossi',
    email: `user${start + index}@email.com`,
    role: 'user',
    status: 'active',
  }));

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

const mockFetch = (...responses: Response[]) => {
  const fetchMock = vi.fn();
  for (const response of responses) {
    fetchMock.mockImplementationOnce(() => Promise.resolve(response));
  }
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

const pagination = () =>
  screen.getByRole('navigation', { name: 'Table pagination' });

// A data router: the drawer asks it to confirm leaving with unsaved changes.
const renderWithClient = (client: QueryClient) =>
  render(
    <QueryClientProvider client={client}>
      <RouterProvider
        router={createMemoryRouter([{ path: '/', element: <AdminHomePage /> }])}
      />
    </QueryClientProvider>,
  );

const renderPage = () => renderWithClient(new QueryClient());

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('AdminHomePage', () => {
  it('shows the Users list heading as the page title', async () => {
    mockFetch(jsonResponse({ users: makeUsers(1), total: 1 }));
    renderPage();

    expect(
      screen.getByRole('heading', { level: 1, name: 'Users list' }),
    ).toBeInTheDocument();
    await screen.findByRole('table');
  });

  it('sets the document title', async () => {
    mockFetch(jsonResponse({ users: makeUsers(1), total: 1 }));
    renderPage();

    expect(document.title).toBe('Users – Careme');
    await screen.findByRole('table');
  });

  it('shows the loading state while the first page loads', async () => {
    mockFetch(jsonResponse({ users: makeUsers(1), total: 1 }));
    renderPage();

    expect(screen.getByText('Loading users…')).toBeInTheDocument();
    await screen.findByRole('table');
  });

  it('shows name, email, role and status of the users', async () => {
    mockFetch(
      jsonResponse({
        users: [
          {
            id: 'u1',
            first_name: 'Chiara',
            last_name: 'Rossi',
            email: 'chiara.rossi@email.com',
            role: 'admin',
            status: 'blocked',
          },
        ],
        total: 1,
      }),
    );
    renderPage();

    const row = await screen.findByRole('row', { name: /Chiara Rossi/ });
    expect(within(row).getByText('chiara.rossi@email.com')).toBeInTheDocument();
    expect(within(row).getByText('Admin')).toBeInTheDocument();
    expect(within(row).getByText('Blocked')).toBeInTheDocument();
  });

  it('asks for the default page size of 10', async () => {
    const fetchMock = mockFetch(
      jsonResponse({ users: makeUsers(1), total: 1 }),
    );
    renderPage();

    await screen.findByRole('table');

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/users?offset=0&limit=10',
      undefined,
    );
    expect(screen.getByLabelText('Rows per page')).toHaveValue('10');
  });

  it('shows the empty state when there are no users', async () => {
    mockFetch(jsonResponse({ users: [], total: 0 }));
    renderPage();

    expect(
      await screen.findByRole('heading', { name: 'No users yet' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  describe('search', () => {
    const getSearchbox = () =>
      screen.getByRole('searchbox', { name: 'Search users by name or email' });

    it('searches on Enter and goes back to the first page', async () => {
      const user = userEvent.setup();
      const fetchMock = mockFetch(
        jsonResponse({ users: makeUsers(10), total: 25 }),
        jsonResponse({ users: makeUsers(10, 10), total: 25 }),
        jsonResponse({ users: makeUsers(1), total: 1 }),
      );
      renderPage();
      await screen.findByRole('table');
      await user.click(screen.getByRole('button', { name: 'Next page' }));
      await waitFor(() =>
        expect(pagination()).toHaveTextContent('11–20 of 25'),
      );

      await user.type(getSearchbox(), '  anna{Enter}');

      await waitFor(() => expect(pagination()).toHaveTextContent('1–1 of 1'));
      expect(fetchMock).toHaveBeenLastCalledWith(
        '/api/users?offset=0&limit=10&search=anna',
        undefined,
      );
    });

    it('shows the empty state of a search and announces it', async () => {
      const user = userEvent.setup();
      mockFetch(
        jsonResponse({ users: makeUsers(2), total: 2 }),
        jsonResponse({ users: [], total: 0 }),
      );
      renderPage();
      await screen.findByRole('table');

      await user.type(getSearchbox(), 'zzz{Enter}');

      expect(
        await screen.findByRole('heading', { name: 'No users found' }),
      ).toBeInTheDocument();
      expect(screen.getByRole('status')).toHaveTextContent('No users found');
      // The field stays, to try another term.
      expect(getSearchbox()).toHaveValue('zzz');
    });

    it('keeps the list and announces the loading while it searches', async () => {
      const user = userEvent.setup();
      let answerSearch: (response: Response) => void = () => undefined;
      vi.stubGlobal(
        'fetch',
        vi
          .fn()
          .mockResolvedValueOnce(
            jsonResponse({ users: makeUsers(2), total: 2 }),
          )
          .mockImplementationOnce(
            () =>
              new Promise<Response>((resolve) => {
                answerSearch = resolve;
              }),
          ),
      );
      renderPage();
      await screen.findByRole('table');

      await user.type(getSearchbox(), 'name1{Enter}');

      expect(await screen.findByText('Loading users…')).toBeInTheDocument();
      expect(screen.getByRole('table')).toBeInTheDocument();

      act(() =>
        answerSearch(jsonResponse({ users: makeUsers(1, 1), total: 1 })),
      );
      await waitFor(() =>
        expect(screen.queryByText('Loading users…')).not.toBeInTheDocument(),
      );
    });

    it('restores the full list when the field is cleared', async () => {
      const user = userEvent.setup();
      const fetchMock = mockFetch(
        jsonResponse({ users: makeUsers(2), total: 2 }),
        jsonResponse({ users: makeUsers(1), total: 1 }),
      );
      renderPage();
      await screen.findByRole('table');
      await user.type(getSearchbox(), 'name1{Enter}');
      await waitFor(() => expect(pagination()).toHaveTextContent('1–1 of 1'));

      await user.clear(getSearchbox());

      // Back at once from the cache, with no new request.
      await waitFor(() => expect(pagination()).toHaveTextContent('1–2 of 2'));
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('shows an inline error and sends no request for a forbidden character', async () => {
      const user = userEvent.setup();
      const fetchMock = mockFetch(
        jsonResponse({ users: makeUsers(2), total: 2 }),
      );
      renderPage();
      await screen.findByRole('table');

      await user.type(getSearchbox(), '50%{Enter}');

      expect(getSearchbox()).toBeInvalid();
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Search contains invalid characters',
      );
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('does not send a term longer than 100 characters', async () => {
      const user = userEvent.setup();
      const fetchMock = mockFetch(
        jsonResponse({ users: makeUsers(2), total: 2 }),
      );
      renderPage();
      await screen.findByRole('table');

      await user.click(getSearchbox());
      await user.paste('a'.repeat(101));
      await user.keyboard('{Enter}');

      expect(screen.getByRole('alert')).toHaveTextContent(
        'Search is too long (max 100 characters)',
      );
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });

  it('shows the error and asks again on "Try again"', async () => {
    const user = userEvent.setup();
    const fetchMock = mockFetch(
      new Response(null, { status: 500 }),
      new Response(null, { status: 500 }),
      jsonResponse({ users: makeUsers(1), total: 1 }),
    );
    renderPage();

    expect(
      await screen.findByText('We couldn’t load the users', undefined, {
        timeout: 3000,
      }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('table')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('shows the range and goes to the next page with Next', async () => {
    const user = userEvent.setup();
    const fetchMock = mockFetch(
      jsonResponse({ users: makeUsers(10), total: 12 }),
      jsonResponse({ users: makeUsers(2, 10), total: 12 }),
    );
    renderPage();
    await screen.findByRole('table');
    expect(pagination()).toHaveTextContent('1–10 of 12');

    await user.click(screen.getByRole('button', { name: 'Next page' }));

    expect(await screen.findByText('Name11 Rossi')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/users?offset=10&limit=10',
      undefined,
    );
    // The table shows the page, not the pages added up.
    expect(screen.getAllByRole('row')).toHaveLength(3);
    expect(screen.queryByText('Name0 Rossi')).not.toBeInTheDocument();
    expect(pagination()).toHaveTextContent('11–12 of 12');
  });

  it('goes back with Previous without asking the API again', async () => {
    const user = userEvent.setup();
    const fetchMock = mockFetch(
      jsonResponse({ users: makeUsers(10), total: 12 }),
      jsonResponse({ users: makeUsers(2, 10), total: 12 }),
    );
    renderPage();
    await screen.findByRole('table');
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    await screen.findByText('Name11 Rossi');

    await user.click(screen.getByRole('button', { name: 'Previous page' }));

    expect(await screen.findByText('Name0 Rossi')).toBeInTheDocument();
    expect(pagination()).toHaveTextContent('1–10 of 12');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('disables both arrows when everything fits in one page', async () => {
    mockFetch(jsonResponse({ users: makeUsers(3), total: 3 }));
    renderPage();
    await screen.findByRole('table');

    expect(pagination()).toHaveTextContent('1–3 of 3');
    expect(
      screen.getByRole('button', { name: 'Previous page' }),
    ).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('button', { name: 'Next page' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('shows the error when the next page fails, and retries it', async () => {
    const user = userEvent.setup();
    mockFetch(
      jsonResponse({ users: makeUsers(10), total: 12 }),
      new Response(null, { status: 500 }),
      new Response(null, { status: 500 }),
      jsonResponse({ users: makeUsers(2, 10), total: 12 }),
    );
    renderPage();
    await screen.findByRole('table');

    await user.click(screen.getByRole('button', { name: 'Next page' }));

    expect(
      await screen.findByText('We couldn’t load the users', undefined, {
        timeout: 3000,
      }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Name11 Rossi')).toBeInTheDocument();
  });

  it('goes back to the first page with the page size the admin picks', async () => {
    const user = userEvent.setup();
    const fetchMock = mockFetch(
      jsonResponse({ users: makeUsers(10), total: 12 }),
      jsonResponse({ users: makeUsers(2, 10), total: 12 }),
      jsonResponse({ users: makeUsers(5), total: 12 }),
    );
    renderPage();
    await screen.findByRole('table');
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    await screen.findByText('Name11 Rossi');

    await user.selectOptions(screen.getByLabelText('Rows per page'), '5');

    await waitFor(() => expect(pagination()).toHaveTextContent('1–5 of 12'));
    expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/users?offset=0&limit=5',
      undefined,
    );
  });

  it('offers the page sizes 5, 10 and 20', async () => {
    mockFetch(jsonResponse({ users: makeUsers(1), total: 1 }));
    renderPage();
    await screen.findByRole('table');

    const options = within(screen.getByLabelText('Rows per page'))
      .getAllByRole('option')
      .map((option) => option.textContent);
    expect(options).toEqual(['5', '10', '20']);
  });

  it('announces the range', async () => {
    mockFetch(jsonResponse({ users: makeUsers(10), total: 12 }));
    renderPage();

    const range = await screen.findByText('1–10');
    expect(range.parentElement).toHaveAttribute('role', 'status');
  });

  it('goes back to a page that worked from the error of the next one', async () => {
    const user = userEvent.setup();
    mockFetch(
      jsonResponse({ users: makeUsers(10), total: 12 }),
      new Response(null, { status: 500 }),
      new Response(null, { status: 500 }),
    );
    renderPage();
    await screen.findByRole('table');
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    await screen.findByText('We couldn’t load the users', undefined, {
      timeout: 3000,
    });

    await user.click(screen.getByRole('button', { name: 'Previous page' }));

    expect(await screen.findByText('Name0 Rossi')).toBeInTheDocument();
    expect(pagination()).toHaveTextContent('1–10 of 12');
  });

  it('goes back to the last page when the current one is past it', async () => {
    const user = userEvent.setup();
    mockFetch(
      jsonResponse({ users: makeUsers(10), total: 25 }),
      jsonResponse({ users: makeUsers(10, 10), total: 25 }),
      // Users deleted meanwhile: the third page is empty and the total fell.
      jsonResponse({ users: [], total: 20 }),
      // The second page, asked again because its total was out of date.
      jsonResponse({ users: makeUsers(10, 10), total: 20 }),
    );
    renderPage();
    await screen.findByRole('table');
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    await screen.findByText('Name10 Rossi');

    await user.click(screen.getByRole('button', { name: 'Next page' }));

    await waitFor(() => expect(pagination()).toHaveTextContent('11–20 of 20'));
    expect(screen.getByText('Name10 Rossi')).toBeInTheDocument();
  });

  it('ends the session when the API answers 403', async () => {
    const onUnauthorized = vi.fn();
    const unregister = setUnauthorizedHandler(onUnauthorized);
    mockFetch(new Response(null, { status: 403 }));

    renderWithClient(
      new QueryClient({
        queryCache: new QueryCache({ onError: handleUnauthorized }),
      }),
    );

    await waitFor(() => expect(onUnauthorized).toHaveBeenCalledTimes(1));
    unregister();
  });

  it('opens the Create User drawer from the header button', async () => {
    const user = userEvent.setup();
    mockFetch(jsonResponse({ users: makeUsers(1), total: 1 }));
    renderPage();
    await screen.findByRole('table');

    await user.click(screen.getByRole('button', { name: 'Add user' }));

    const drawer = screen.getByRole('dialog', { name: 'Create User' });
    expect(within(drawer).getByLabelText('First name*')).toBeInTheDocument();
    expect(within(drawer).getByLabelText('Email*')).toBeInTheDocument();
  });

  it('creates a user, shows the success message and asks the list again', async () => {
    const user = userEvent.setup();
    const fetchMock = mockFetch(
      jsonResponse({ users: makeUsers(1), total: 1 }),
      jsonResponse({ user: { id: 'n1' }, recoveryEmailSent: true }, 201),
      jsonResponse({ users: makeUsers(2), total: 2 }),
    );
    renderPage();
    await screen.findByRole('table');
    await user.click(screen.getByRole('button', { name: 'Add user' }));

    await user.type(screen.getByLabelText('First name*'), 'Anna');
    await user.type(screen.getByLabelText('Last name*'), 'Rossi');
    await user.type(screen.getByLabelText('Email*'), 'anna@example.com');
    await user.click(screen.getByRole('button', { name: 'Create User' }));

    expect(
      await screen.findByText('User created successfully'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('An email to set the password was sent.'),
    ).toBeInTheDocument();
    await waitFor(() => expect(pagination()).toHaveTextContent('1–2 of 2'));
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  describe('the message after creating a user', () => {
    const createUser = async (user: ReturnType<typeof userEvent.setup>) => {
      await screen.findByRole('table');
      await user.click(screen.getByRole('button', { name: 'Add user' }));
      await user.type(screen.getByLabelText('First name*'), 'Anna');
      await user.type(screen.getByLabelText('Last name*'), 'Rossi');
      await user.type(screen.getByLabelText('Email*'), 'anna@example.com');
      await user.click(screen.getByRole('button', { name: 'Create User' }));
    };

    const setup = (recoveryEmailSent: boolean) => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      mockFetch(
        jsonResponse({ users: makeUsers(1), total: 1 }),
        jsonResponse({ user: { id: 'n1' }, recoveryEmailSent }, 201),
        jsonResponse({ users: makeUsers(2), total: 2 }),
      );
      renderPage();
      return userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    };

    afterEach(() => {
      vi.useRealTimers();
    });

    it('goes away by itself when the user was created and the email sent', async () => {
      const user = setup(true);
      await createUser(user);
      const message = await screen.findByText('User created successfully');

      act(() => {
        vi.advanceTimersByTime(FEEDBACK_AUTO_CLOSE_MS + 1000);
      });

      expect(message).not.toBeInTheDocument();
    });

    it('stays when the email was not sent, until the admin closes it', async () => {
      const user = setup(false);
      await createUser(user);
      expect(await screen.findByText(/could not be sent/)).toBeInTheDocument();

      act(() => {
        vi.advanceTimersByTime(FEEDBACK_AUTO_CLOSE_MS * 3);
      });

      expect(screen.getByText(/could not be sent/)).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Close message' }));

      expect(screen.queryByText(/could not be sent/)).not.toBeInTheDocument();
    });

    it('has no close button on the success message', async () => {
      const user = setup(true);
      await createUser(user);
      await screen.findByText('User created successfully');

      expect(
        screen.queryByRole('button', { name: 'Close message' }),
      ).not.toBeInTheDocument();
    });
  });

  describe('the detail of a user', () => {
    // Answers the list, the detail and the update of a user.
    const mockUserApi = () => {
      const [first] = makeUsers(1);
      // What the PUT answers with: the user without the email.
      const withoutEmail = {
        id: first.id,
        first_name: first.first_name,
        last_name: first.last_name,
        role: first.role,
        status: first.status,
      };
      const fetchMock = vi.fn((url: string, init?: RequestInit) => {
        if (url.startsWith('/api/users/')) {
          return Promise.resolve(
            init?.method === 'PUT'
              ? jsonResponse({ user: { ...withoutEmail, first_name: 'Anna' } })
              : jsonResponse({ user: first }),
          );
        }
        return Promise.resolve(jsonResponse({ users: [first], total: 1 }));
      });
      vi.stubGlobal('fetch', fetchMock);
      return fetchMock;
    };

    it('opens from the name of a user, with the user asked by id', async () => {
      const fetchMock = mockUserApi();
      const user = userEvent.setup();
      renderPage();
      await screen.findByRole('table');

      await user.click(
        screen.getByRole('button', { name: 'Open details of Name0 Rossi' }),
      );

      expect(
        await screen.findByRole('dialog', { name: 'Name0 Rossi' }),
      ).toBeVisible();
      expect(
        await screen.findByRole('button', { name: 'Update' }),
      ).toBeVisible();
      expect(fetchMock).toHaveBeenCalledWith('/api/users/u0', undefined);
    });

    it('shows the new name in the list after an update', async () => {
      mockUserApi();
      const user = userEvent.setup();
      renderPage();
      await screen.findByRole('table');
      await user.click(
        screen.getByRole('button', { name: 'Open details of Name0 Rossi' }),
      );
      await user.click(await screen.findByRole('button', { name: 'Update' }));

      // The drawer to add a user has the same fields, closed but in the page.
      const firstName = within(
        screen.getByRole('dialog', { name: 'Update User' }),
      ).getByLabelText('First name*');
      await user.clear(firstName);
      await user.type(firstName, 'Anna');
      await user.click(screen.getByRole('button', { name: 'Update' }));

      await waitFor(() =>
        expect(screen.getAllByText('User updated successfully')).toHaveLength(
          2,
        ),
      );
    });
  });

  it('starts every drawer with an empty form', async () => {
    const user = userEvent.setup();
    mockFetch(jsonResponse({ users: makeUsers(1), total: 1 }));
    renderPage();
    await screen.findByRole('table');

    await user.click(screen.getByRole('button', { name: 'Add user' }));
    await user.type(screen.getByLabelText('First name*'), 'Anna');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await user.click(screen.getByRole('button', { name: 'Discard' }));
    await user.click(screen.getByRole('button', { name: 'Add user' }));

    expect(screen.getByLabelText('First name*')).toHaveValue('');
  });

  it('deletes a user from the detail, closes it and asks the list again', async () => {
    const fetchMock = vi.fn((url: string, init?: RequestInit) => {
      if (init?.method === 'DELETE') {
        return Promise.resolve(new Response(null, { status: 204 }));
      }
      if (url.startsWith('/api/users/u0')) {
        return Promise.resolve(jsonResponse({ user: makeUsers(1)[0] }));
      }
      return Promise.resolve(jsonResponse({ users: makeUsers(1), total: 1 }));
    });
    vi.stubGlobal('fetch', fetchMock);
    renderPage();

    await userEvent.click(
      await screen.findByRole('button', { name: /Open details of Name0/ }),
    );
    await userEvent.click(
      await screen.findByRole('button', { name: 'Delete' }),
    );
    const modal = screen.getByRole('alertdialog', { name: 'Delete user' });
    await userEvent.click(
      within(modal).getByRole('button', { name: 'Delete' }),
    );

    expect(
      await screen.findByText('User deleted successfully'),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith('/api/users/u0', {
      method: 'DELETE',
    });
    expect(
      screen.queryByRole('alertdialog', { name: 'Delete user' }),
    ).not.toBeInTheDocument();
    // The button that had the focus is gone: the page takes it.
    await waitFor(() =>
      expect(
        screen
          .getByRole('heading', { level: 1, name: 'Users list' })
          .closest('[tabindex="-1"]'),
      ).toHaveFocus(),
    );
    const listCalls = fetchMock.mock.calls.filter(([url]) =>
      url.startsWith('/api/users?'),
    );
    await waitFor(() => expect(listCalls.length).toBeGreaterThan(1));
  });
});
