import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import type { SubmitEvent } from 'react';

type SubmitResult = { ok: true } | { ok: false; reason: string };

interface UseSubmitOptions<Result extends SubmitResult> {
  isValid: boolean;
  action: () => Promise<Result>;
  onSuccess: (result: Extract<Result, { ok: true }>) => void;
}

// Shared submit flow of the forms: ignores the submit when the form is
// invalid or already sending, and exposes the pending state and the reason
// of the last failure. The actions never throw: they report failures as
// `{ ok: false, reason }`, which is not an error for React Query.
export function useSubmit<Result extends SubmitResult>({
  isValid,
  action,
  onSuccess,
}: UseSubmitOptions<Result>) {
  const { mutate, isPending, data, reset } = useMutation({
    mutationFn: action,
    onSuccess: (result) => {
      if (result.ok) {
        onSuccess(result as Extract<Result, { ok: true }>);
      }
    },
  });

  // A submit refused because the form is not valid: the form says why, so the
  // user is not left wondering why nothing happened.
  const [wasRefused, setWasRefused] = useState(false);

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isPending) {
      return;
    }
    if (!isValid) {
      setWasRefused(true);
      return;
    }
    setWasRefused(false);
    mutate();
  };

  // `data` is cleared by React Query when a new mutation starts.
  // TS narrows `reason` only to `string`, not to the reasons of this action.
  const errorReason =
    data && !data.ok
      ? (data.reason as Extract<Result, { ok: false }>['reason'])
      : null;

  // `reset` forgets the last failure and the refused submit, for a form that is
  // shown again.
  const resetSubmit = () => {
    reset();
    setWasRefused(false);
  };

  return {
    isSubmitting: isPending,
    errorReason,
    // Cleared as soon as the form is valid: then the refusal is no longer true.
    isInvalidAttempt: wasRefused && !isValid,
    handleSubmit,
    reset: resetSubmit,
  };
}
