import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { createMemoryRouter, Link, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { DetailStatus } from '@/hooks/useDetailMode/useDetailMode';
import DetailDrawer from './DetailDrawer';

interface HarnessProps {
  onClose?: () => void;
  onDelete?: () => void;
  onRetry?: () => void;
  status?: DetailStatus;
  isUpdated?: boolean;
  isDirty?: boolean;
  isSubmitting?: boolean;
  announcement?: string;
  subtitle?: string;
}

// Holds the mode as a page does with useDetailMode, so that the drawer can be
// driven through its buttons.
const Harness = ({
  onClose = vi.fn(),
  onDelete,
  onRetry = vi.fn(),
  status = 'ready',
  isUpdated = false,
  isDirty = false,
  isSubmitting = false,
  announcement = '',
  subtitle,
}: HarnessProps) => {
  const [mode, setMode] = useState<'view' | 'edit'>('view');
  const isEditing = mode === 'edit' && status === 'ready';
  return (
    <DetailDrawer
      data-testid="test-drawer"
      open
      title={isEditing ? 'Update Thing' : 'Thing'}
      subtitle={subtitle}
      announcement={announcement}
      noun="thing"
      updatedMessage="Thing updated"
      status={status}
      isEditing={isEditing}
      isUpdated={isUpdated}
      view={status === 'ready' ? <p>The thing</p> : undefined}
      renderEditForm={(onCancel) => (
        <form>
          <input aria-label="Name" />
          <button type="button" onClick={onCancel}>
            Cancel edit
          </button>
        </form>
      )}
      isDirty={isDirty}
      isSubmitting={isSubmitting}
      onStartEdit={() => setMode('edit')}
      onEndEdit={() => setMode('view')}
      onRetry={onRetry}
      onClose={onClose}
      onDelete={onDelete}
    />
  );
};

const renderDrawer = (props: HarnessProps = {}) => {
  const router = createMemoryRouter([
    {
      path: '/',
      element: (
        <>
          <Link to="/other">Go elsewhere</Link>
          <Harness {...props} />
        </>
      ),
    },
    { path: '/other', element: <p>Other page</p> },
  ]);
  return { router, ...render(<RouterProvider router={router} />) };
};

const confirmModal = () =>
  screen.queryByRole('alertdialog', { name: 'Unsaved changes' });

describe('DetailDrawer', () => {
  it('shows the view with Update, and the title and subtitle', () => {
    renderDrawer({ subtitle: 'Some brand' });

    expect(screen.getByText('The thing')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Update' })).toBeInTheDocument();
    expect(screen.getByText('Some brand')).toBeInTheDocument();
    expect(screen.getByTestId('test-drawer')).toBeInTheDocument();
  });

  it('names the content like the title, for where the focus can land', () => {
    renderDrawer();

    expect(screen.getByRole('group', { name: 'Thing' })).toBeInTheDocument();
  });

  it('shows Delete only when the page can delete', () => {
    const { unmount } = renderDrawer();
    expect(
      screen.queryByRole('button', { name: 'Delete' }),
    ).not.toBeInTheDocument();
    unmount();

    renderDrawer({ onDelete: vi.fn() });
    expect(screen.getByRole('button', { name: 'Delete' })).toBeInTheDocument();
  });

  it('asks the page to delete', async () => {
    const onDelete = vi.fn();
    renderDrawer({ onDelete });

    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'Delete' }));

    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it('shows no actions while the item is not there', () => {
    renderDrawer({ status: 'loading' });

    expect(screen.getAllByText('Loading thing…')).not.toHaveLength(0);
    expect(
      screen.queryByRole('button', { name: 'Update' }),
    ).not.toBeInTheDocument();
  });

  it('says that the item is loading in the live region that was already there', () => {
    renderDrawer({ status: 'loading' });

    // The loader appears already filled, which many screen readers do not
    // read: it is hidden from them, and this region says it instead.
    const [announcement] = screen.getAllByRole('status');
    expect(announcement).toHaveTextContent('Loading thing…');
    expect(screen.getAllByText('Loading thing…')).toHaveLength(2);
  });

  it('says that the item was loaded once it is there', () => {
    renderDrawer({ status: 'ready', announcement: 'Thing, loaded' });

    const [announcement] = screen.getAllByRole('status');
    expect(announcement).toHaveTextContent('Thing, loaded');
  });

  it('says the item is not found, without a retry', () => {
    renderDrawer({ status: 'not-found' });

    expect(screen.getByText('Thing not found')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Try again' }),
    ).not.toBeInTheDocument();
  });

  it('offers to try again, and the focus stays in the content', async () => {
    const onRetry = vi.fn();
    renderDrawer({ status: 'error', onRetry });

    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'Try again' }));

    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('group', { name: 'Thing' })).toHaveFocus();
  });

  it('opens the form, with the title of the edit', async () => {
    renderDrawer();

    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'Update' }));

    expect(screen.getByLabelText('Name')).toBeInTheDocument();
    expect(
      screen.getByRole('dialog', { name: 'Update Thing' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Update' }),
    ).not.toBeInTheDocument();
  });

  it('gives the focus to Update when the edit is left', async () => {
    renderDrawer();
    const actor = userEvent.setup();
    await actor.click(screen.getByRole('button', { name: 'Update' }));

    await actor.click(screen.getByRole('button', { name: 'Cancel edit' }));

    expect(screen.getByRole('button', { name: 'Update' })).toHaveFocus();
  });

  it('closes at once from the view', async () => {
    const onClose = vi.fn();
    renderDrawer({ onClose, isDirty: true });

    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'Close' }));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(confirmModal()).not.toBeInTheDocument();
  });

  it('leaves a clean edit without asking', async () => {
    renderDrawer();
    const actor = userEvent.setup();
    await actor.click(screen.getByRole('button', { name: 'Update' }));

    await actor.click(screen.getByRole('button', { name: 'Cancel edit' }));

    expect(confirmModal()).not.toBeInTheDocument();
    expect(screen.getByText('The thing')).toBeInTheDocument();
  });

  it('asks before leaving an edit with changes, and keeps editing', async () => {
    renderDrawer({ isDirty: true });
    const actor = userEvent.setup();
    await actor.click(screen.getByRole('button', { name: 'Update' }));

    await actor.click(screen.getByRole('button', { name: 'Cancel edit' }));
    expect(confirmModal()).toBeInTheDocument();
    await actor.click(screen.getByRole('button', { name: 'Continue editing' }));

    expect(confirmModal()).not.toBeInTheDocument();
    expect(screen.getByLabelText('Name')).toBeInTheDocument();
  });

  it('goes back to the view on Discard after Cancel, without closing', async () => {
    const onClose = vi.fn();
    renderDrawer({ onClose, isDirty: true });
    const actor = userEvent.setup();
    await actor.click(screen.getByRole('button', { name: 'Update' }));
    await actor.click(screen.getByRole('button', { name: 'Cancel edit' }));

    await actor.click(screen.getByRole('button', { name: 'Discard' }));

    expect(screen.getByText('The thing')).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('closes on Discard after the X, Esc or a click outside asked to close', async () => {
    const onClose = vi.fn();
    renderDrawer({ onClose, isDirty: true });
    const actor = userEvent.setup();
    await actor.click(screen.getByRole('button', { name: 'Update' }));

    await actor.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).not.toHaveBeenCalled();
    await actor.click(screen.getByRole('button', { name: 'Discard' }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('does not close on a click outside, which could lose an edit', () => {
    const onClose = vi.fn();
    renderDrawer({ onClose });

    fireEvent.click(screen.getByTestId('test-drawer'));

    expect(onClose).not.toHaveBeenCalled();
  });

  it('does not leave while the form is being sent', async () => {
    const onClose = vi.fn();
    renderDrawer({ onClose, isDirty: true, isSubmitting: true });
    const actor = userEvent.setup();
    await actor.click(screen.getByRole('button', { name: 'Update' }));

    await actor.click(screen.getByRole('button', { name: 'Close' }));

    expect(onClose).not.toHaveBeenCalled();
    expect(confirmModal()).not.toBeInTheDocument();
  });

  it('holds back a navigation while the edit has changes', async () => {
    const { router } = renderDrawer({ isDirty: true });
    const actor = userEvent.setup();
    await actor.click(screen.getByRole('button', { name: 'Update' }));

    await actor.click(screen.getByRole('link', { name: 'Go elsewhere' }));

    expect(confirmModal()).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
  });

  it('lets a navigation through while only viewing', async () => {
    const { router } = renderDrawer({ isDirty: true });

    await userEvent
      .setup()
      .click(screen.getByRole('link', { name: 'Go elsewhere' }));

    expect(router.state.location.pathname).toBe('/other');
  });

  it('announces the item once, and the update in its own region', () => {
    renderDrawer({ announcement: 'Thing, loaded', isUpdated: true });

    expect(screen.getByText('Thing, loaded')).toBeInTheDocument();
    expect(screen.getByText('Thing updated')).toBeInTheDocument();
  });

  it('says nothing about an update that did not happen', () => {
    renderDrawer({ announcement: '' });

    expect(screen.queryByText('Thing updated')).not.toBeInTheDocument();
  });

  it('closes with Esc from the view', () => {
    const onClose = vi.fn();
    renderDrawer({ onClose });

    act(() => {
      fireEvent(
        screen.getByTestId('test-drawer'),
        new Event('cancel', { cancelable: true }),
      );
    });

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
