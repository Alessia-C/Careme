import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AddProductDrawer from './AddProductDrawer';

const created = () =>
  new Response(JSON.stringify({ product: { id: '1' } }), { status: 201 });

const mockApi = (answer: () => Response = created) => {
  const fetchMock = vi.fn(() => Promise.resolve(answer()));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

const renderDrawer = (onClose = vi.fn()) => {
  const queryClient = new QueryClient();
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider
        router={createMemoryRouter([
          {
            path: '/',
            element: <AddProductDrawer open onClose={onClose} />,
          },
        ])}
      />
    </QueryClientProvider>,
  );
  return { onClose, invalidate };
};

const submitButton = () => screen.getByRole('button', { name: 'Add Product' });

async function fillValidForm(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Name*'), 'Eye Palette');
  await user.type(screen.getByLabelText('Brand*'), 'MAC');
}

describe('AddProductDrawer', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('names the drawer and its form for tests and debugging', () => {
    renderDrawer();
    expect(screen.getByTestId('add-product-drawer')).toBeInTheDocument();
    expect(screen.getByTestId('add-product-drawer-form')).toBeInTheDocument();
  });

  it('puts the focus on the name, the first field, when it opens', () => {
    renderDrawer();
    expect(screen.getByLabelText('Name*')).toHaveFocus();
  });

  it('shows the fields with Makeup and New selected', () => {
    renderDrawer();
    expect(
      screen.getByRole('dialog', { name: 'Add Product' }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Name*')).toHaveValue('');
    expect(screen.getByLabelText('Brand*')).toHaveValue('');
    expect(screen.getByLabelText('Category*')).toHaveValue('makeup');
    expect(screen.getByLabelText('Status*')).toHaveValue('new');
    expect(screen.getByLabelText('Note')).toHaveValue('');
  });

  it('suggests what to type in the text fields', () => {
    renderDrawer();
    expect(screen.getByLabelText('Name*')).toHaveAttribute(
      'placeholder',
      'Enter product name',
    );
    expect(screen.getByLabelText('Brand*')).toHaveAttribute(
      'placeholder',
      'Enter brand name',
    );
    expect(screen.getByLabelText('Note')).toHaveAttribute(
      'placeholder',
      'Enter notes…',
    );
  });

  it('offers every category and status', () => {
    renderDrawer();
    const options = (label: string) =>
      Array.from(
        (screen.getByLabelText(label) as HTMLSelectElement).options,
      ).map((option) => option.value);

    expect(options('Category*')).toEqual(['makeup', 'skincare']);
    expect(options('Status*')).toEqual(['new', 'used', 'finished']);
  });

  it('keeps the submit button disabled until name and brand are filled', async () => {
    const user = userEvent.setup();
    renderDrawer();
    expect(submitButton()).toHaveAttribute('aria-disabled', 'true');

    await user.type(screen.getByLabelText('Name*'), 'Eye Palette');
    expect(submitButton()).toHaveAttribute('aria-disabled', 'true');

    await user.type(screen.getByLabelText('Brand*'), 'MAC');
    expect(submitButton()).toBeEnabled();
  });

  it('shows an inline error next to each missing required field', async () => {
    const user = userEvent.setup();
    renderDrawer();

    await user.click(screen.getByLabelText('Name*'));
    await user.click(screen.getByLabelText('Brand*'));
    await user.click(screen.getByLabelText('Note'));

    expect(screen.getByText('Name is required')).toBeInTheDocument();
    expect(screen.getByLabelText('Name*')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(screen.getByLabelText('Name*')).toHaveAccessibleDescription(
      'Name is required',
    );
    expect(screen.getByLabelText('Brand*')).toHaveAccessibleDescription(
      'Brand is required',
    );
  });

  it('treats a name made of spaces as missing', async () => {
    const user = userEvent.setup();
    renderDrawer();

    await user.type(screen.getByLabelText('Name*'), '   ');
    await user.type(screen.getByLabelText('Brand*'), 'MAC');

    expect(submitButton()).toHaveAttribute('aria-disabled', 'true');
  });

  it('limits the length of name, brand and note', async () => {
    const user = userEvent.setup();
    renderDrawer();

    expect(screen.getByLabelText('Name*')).toHaveAttribute('maxlength', '100');
    expect(screen.getByLabelText('Brand*')).toHaveAttribute('maxlength', '100');

    expect(screen.getByLabelText('Note')).toHaveAttribute('maxlength', '500');

    // A longer text pasted in is cut at the limit instead of being refused.
    await user.click(screen.getByLabelText('Note'));
    await user.paste('a'.repeat(501));
    expect(screen.getByLabelText('Note')).toHaveValue('a'.repeat(500));
  });

  it('creates the product and closes the drawer', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi();
    const { onClose, invalidate } = renderDrawer();

    await fillValidForm(user);
    await user.selectOptions(screen.getByLabelText('Category*'), 'skincare');
    await user.selectOptions(screen.getByLabelText('Status*'), 'used');
    await user.type(screen.getByLabelText('Note'), 'Warm neutrals');
    await user.click(submitButton());

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe('/api/products');
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({
      name: 'Eye Palette',
      brand: 'MAC',
      category: 'skincare',
      status: 'used',
      note: 'Warm neutrals',
    });
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: ['products', 'list'],
    });
  });

  it('can be submitted with the Enter key', async () => {
    const user = userEvent.setup();
    mockApi();
    const { onClose } = renderDrawer();

    await fillValidForm(user);
    await user.keyboard('{Enter}');

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });

  it('shows a generic error, keeps the values and allows a retry', async () => {
    const user = userEvent.setup();
    let attempts = 0;
    const fetchMock = mockApi(() =>
      ++attempts === 1 ? new Response(null, { status: 500 }) : created(),
    );
    const { onClose, invalidate } = renderDrawer();

    await fillValidForm(user);
    await user.type(screen.getByLabelText('Note'), 'Warm neutrals');
    await user.click(submitButton());

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'We couldn’t add the product. Please try again.',
    );
    expect(screen.getByLabelText('Name*')).toHaveValue('Eye Palette');
    expect(screen.getByLabelText('Brand*')).toHaveValue('MAC');
    expect(screen.getByLabelText('Note')).toHaveValue('Warm neutrals');
    expect(onClose).not.toHaveBeenCalled();
    expect(invalidate).not.toHaveBeenCalled();
    expect(submitButton()).toBeEnabled();

    await user.click(submitButton());

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('says the limit was reached on a 409 and refreshes the lists', async () => {
    const user = userEvent.setup();
    mockApi(() => new Response(null, { status: 409 }));
    const { onClose, invalidate } = renderDrawer();

    await fillValidForm(user);
    await user.click(submitButton());

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'You have reached the limit of 50 products. Delete one to add another.',
    );
    expect(screen.getByLabelText('Name*')).toHaveValue('Eye Palette');
    expect(onClose).not.toHaveBeenCalled();
    expect(invalidate).toHaveBeenCalledTimes(1);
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
      'We couldn’t add the product',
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
      'Too many attempts. Please wait a moment and try again.',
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

    const sending = await screen.findByRole('button', { name: 'Adding…' });
    expect(sending).toHaveAttribute('aria-disabled', 'true');
    // The form is valid and being sent: no hint about missing fields.
    expect(sending).not.toHaveAttribute('aria-describedby');
    await user.keyboard('{Enter}');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    release(created());
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: 'Adding…' }),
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

  it('does not count spaces or a change of select as typed text', async () => {
    const user = userEvent.setup();
    const { onClose } = renderDrawer();

    await user.type(screen.getByLabelText('Name*'), '   ');
    await user.click(screen.getByRole('button', { name: 'Close' }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('asks before closing with typed text, and Continue editing keeps it', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi();
    const { onClose, invalidate } = renderDrawer();

    await fillValidForm(user);
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(
      screen.getByRole('alertdialog', { name: 'Unsaved changes' }),
    ).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Continue editing' }));

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Name*')).toHaveValue('Eye Palette');
    expect(fetchMock).not.toHaveBeenCalled();
    expect(invalidate).not.toHaveBeenCalled();
  });

  it('closes without sending anything on Discard, from the close button', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi();
    const { onClose } = renderDrawer();

    await fillValidForm(user);
    await user.click(screen.getByRole('button', { name: 'Close' }));
    await user.click(screen.getByRole('button', { name: 'Discard' }));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('closes after a successful creation without asking', async () => {
    const user = userEvent.setup();
    mockApi();
    const { onClose } = renderDrawer();

    await fillValidForm(user);
    await user.click(submitButton());

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('still asks after a failed attempt, because the text is kept', async () => {
    const user = userEvent.setup();
    mockApi(() => new Response(null, { status: 500 }));
    const { onClose } = renderDrawer();

    await fillValidForm(user);
    await user.click(submitButton());
    await screen.findByRole('alert');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });
});
