import { useState } from 'react';
import { useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard/useUnsavedChangesGuard';

interface LeaveConfirmationOptions<Request> {
  // Leaving now would lose changes: the page and the in-app navigation are held.
  isGuarded: boolean;
  // While the answer is being saved, leaving waits.
  isSubmitting: boolean;
  // Runs when the user leaves: at once when there is nothing to lose, or after
  // Discard. The request says which exit was asked, so the caller knows where
  // to go.
  onLeave: (request: Request) => void;
  // Runs before a held navigation is let through, for what must close first.
  onLeaveNavigation?: () => void;
}

// Shared logic of the forms that ask before losing changes. The caller says
// whether a given exit has changes to lose and what leaving does; the modal
// is rendered by the caller, next to the drawer, so its focus order is kept.
export function useLeaveConfirmation<Request>({
  isGuarded,
  isSubmitting,
  onLeave,
  onLeaveNavigation,
}: LeaveConfirmationOptions<Request>) {
  const [pendingRequest, setPendingRequest] = useState<Request | null>(null);
  const guard = useUnsavedChangesGuard(isGuarded);

  const requestLeave = (request: Request, isDirty: boolean) => {
    if (isSubmitting) return;
    if (isDirty) {
      setPendingRequest(request);
    } else {
      onLeave(request);
    }
  };

  const keepEditing = () => {
    if (guard.isBlocked) guard.stay();
    setPendingRequest(null);
  };

  const discardChanges = () => {
    const request = pendingRequest;
    setPendingRequest(null);
    if (guard.isBlocked) {
      onLeaveNavigation?.();
      guard.proceed();
      return;
    }
    if (request !== null) onLeave(request);
  };

  return {
    isAsking: pendingRequest !== null || guard.isBlocked,
    requestLeave,
    keepEditing,
    discardChanges,
  };
}
