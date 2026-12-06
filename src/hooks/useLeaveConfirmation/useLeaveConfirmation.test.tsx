import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  createMemoryRouter,
  Link,
  RouterProvider,
  type RouteObject,
} from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { useLeaveConfirmation } from './useLeaveConfirmation';

type Request = 'close' | 'cancel';

interface HarnessProps {
  isDirty: boolean;
  isSubmitting?: boolean;
  isGuarded?: boolean;
  onLeave: (request: Request) => void;
  onLeaveNavigation?: () => void;
}

// A form with a Cancel button and a link that leaves the page, so both the
// in-form exits and the navigation can be tested.
const Harness = ({
  isDirty,
  isSubmitting = false,
  isGuarded = isDirty,
  onLeave,
  onLeaveNavigation,
}: HarnessProps) => {
  const { isAsking, requestLeave, keepEditing, discardChanges } =
    useLeaveConfirmation<Request>({
      isGuarded,
      isSubmitting,
      onLeave,
      onLeaveNavigation,
    });
  return (
    <>
      <Link to="/other">Other page link</Link>
      <button onClick={() => requestLeave('cancel', isDirty)}>Cancel</button>
      <button onClick={() => requestLeave('close', isDirty)}>Close</button>
      {isAsking && (
        <>
          <p>Asking</p>
          <button onClick={keepEditing}>Keep editing</button>
          <button onClick={discardChanges}>Discard</button>
        </>
      )}
    </>
  );
};

const renderHarness = (props: HarnessProps) => {
  const routes: RouteObject[] = [
    { path: '/', element: <Harness {...props} /> },
    { path: '/other', element: <p>Other page</p> },
  ];
  render(<RouterProvider router={createMemoryRouter(routes)} />);
};

const dispatchBeforeUnload = () => {
  const event = new Event('beforeunload', { cancelable: true });
  act(() => {
    window.dispatchEvent(event);
  });
  return event;
};

describe('useLeaveConfirmation', () => {
  it('leaves at once, without asking, when there are no changes', async () => {
    const onLeave = vi.fn();
    renderHarness({ isDirty: false, onLeave });
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onLeave).toHaveBeenCalledWith('cancel');
    expect(screen.queryByText('Asking')).not.toBeInTheDocument();
  });

  it('asks before leaving when there are changes', async () => {
    const onLeave = vi.fn();
    renderHarness({ isDirty: true, onLeave });
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.getByText('Asking')).toBeInTheDocument();
    expect(onLeave).not.toHaveBeenCalled();
  });

  it('does nothing while the answer is being saved', async () => {
    const onLeave = vi.fn();
    renderHarness({ isDirty: true, isSubmitting: true, onLeave });
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByText('Asking')).not.toBeInTheDocument();
    expect(onLeave).not.toHaveBeenCalled();
  });

  it('closes the question and keeps the changes on Keep editing', async () => {
    const onLeave = vi.fn();
    renderHarness({ isDirty: true, onLeave });
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    await userEvent.click(screen.getByRole('button', { name: 'Keep editing' }));
    expect(screen.queryByText('Asking')).not.toBeInTheDocument();
    expect(onLeave).not.toHaveBeenCalled();
  });

  it('leaves with the pending request on Discard', async () => {
    const onLeave = vi.fn();
    renderHarness({ isDirty: true, onLeave });
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await userEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(onLeave).toHaveBeenCalledWith('cancel');
    expect(screen.queryByText('Asking')).not.toBeInTheDocument();
  });

  it('holds an in-app navigation and stays on Keep editing', async () => {
    const onLeave = vi.fn();
    renderHarness({ isDirty: true, onLeave });
    await userEvent.click(
      screen.getByRole('link', { name: 'Other page link' }),
    );
    expect(screen.getByText('Asking')).toBeInTheDocument();
    expect(screen.queryByText('Other page')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Keep editing' }));
    expect(
      screen.getByRole('link', { name: 'Other page link' }),
    ).toBeInTheDocument();
  });

  it('lets a held navigation through on Discard, running the navigation callback first', async () => {
    const onLeave = vi.fn();
    const onLeaveNavigation = vi.fn();
    renderHarness({ isDirty: true, onLeave, onLeaveNavigation });
    await userEvent.click(
      screen.getByRole('link', { name: 'Other page link' }),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(onLeaveNavigation).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Other page')).toBeInTheDocument();
    expect(onLeave).not.toHaveBeenCalled();
  });

  it('warns on reload only while the form is guarded', () => {
    renderHarness({ isDirty: true, onLeave: vi.fn() });
    expect(dispatchBeforeUnload().defaultPrevented).toBe(true);
  });

  it('does not warn on reload when the form is not guarded', () => {
    renderHarness({ isDirty: true, isGuarded: false, onLeave: vi.fn() });
    expect(dispatchBeforeUnload().defaultPrevented).toBe(false);
  });
});
